'use client';

import { Excalidraw } from '@excalidraw/excalidraw';
import { useState, useCallback, useRef, useEffect } from 'react';
import type { ExcalidrawElement, ExcalidrawLinearElement, ExcalidrawTextElement } from '@excalidraw/excalidraw/types/element/types';
import type { AppState, BinaryFiles } from '@excalidraw/excalidraw/types/types';
import type { ExcalidrawImperativeAPI } from '@excalidraw/excalidraw/types/types';

// Interface for storing element tags
interface ElementTags {
  [elementId: string]: string[];
}

// Interface for storing TF-IDF vectors
interface TfIdfVectors {
  [elementId: string]: { [term: string]: number };
}

// Interface for storing pairwise similarities
interface SimilarityMatrix {
  [elementPair: string]: number;
}

// Interface for the save file format
interface SaveData {
  elements: readonly ExcalidrawElement[];
  tags: ElementTags;
  tfIdf: TfIdfVectors;
}

// Update color constants for RabbitHoles-inspired theme
const DEFAULT_STROKE_COLOR = "#6366f1";  // Indigo-500
const HIGHLIGHT_STROKE_COLOR = "#8b5cf6"; // Purple-500
const CONNECTION_LINE_COLOR = "#4f46e5"; // Indigo-600
const HOVER_CONNECTION_COLOR = "#818cf8"; // Indigo-400
const UI_BACKGROUND = "rgba(17, 24, 39, 0.95)"; // Gray-900 with opacity

// Initialize TF-IDF and tokenizer with error handling
let tokenizer: any = null;
let tfidf: any = null;

// Dynamically import natural
if (typeof window !== 'undefined') {
  import('natural').then(natural => {
    tokenizer = new natural.WordTokenizer();
    tfidf = new natural.TfIdf();
  }).catch(err => {
    console.error('Failed to initialize natural:', err);
  });
}

export default function DrawingCanvas() {
  const [elements, setElements] = useState<readonly ExcalidrawElement[]>([]);
  const [elementTags, setElementTags] = useState<ElementTags>({});
  const [tfIdfVectors, setTfIdfVectors] = useState<TfIdfVectors>({});
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [similarities, setSimilarities] = useState<SimilarityMatrix>({});
  const [similarityThreshold, setSimilarityThreshold] = useState<number>(0.5);
  const [appState, setAppState] = useState<Partial<AppState>>({
    viewBackgroundColor: '#111827', // Gray-900 for dark mode
    currentItemFontFamily: 1,
    theme: 'dark'
  });
  
  const excalidrawRef = useRef<ExcalidrawImperativeAPI | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Add hover state
  const [hoveredElement, setHoveredElement] = useState<string | null>(null);

  // Add search state
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<string[]>([]);

  // Extract hashtags from text
  const extractHashtags = useCallback((text: string): string[] => {
    const hashtagRegex = /#[\w\u0590-\u05ff]+/g;
    return text.match(hashtagRegex)?.map(tag => tag.slice(1)) || [];
  }, []);

  // Check if two elements share any tags
  const hasSharedTags = useCallback((id1: string, id2: string): boolean => {
    const tags1 = elementTags[id1] || [];
    const tags2 = elementTags[id2] || [];
    return tags1.some(tag => tags2.includes(tag));
  }, [elementTags]);

  // Update tags for a specific element
  const updateElementTags = useCallback((element: ExcalidrawElement) => {
    if (element.type === 'text') {
      const hashtags = extractHashtags(element.text);
      if (hashtags.length > 0) {
        setElementTags(prev => ({
          ...prev,
          [element.id]: hashtags
        }));
      } else {
        // Remove tags if no hashtags present
        setElementTags(prev => {
          const newTags = { ...prev };
          delete newTags[element.id];
          return newTags;
        });
      }
    }
  }, [extractHashtags]);

  // Compute TF-IDF for all text elements
  const computeTfIdf = useCallback((elements: readonly ExcalidrawElement[]) => {
    if (!tokenizer || !tfidf) {
      console.warn('Natural language processing not initialized yet');
      return;
    }

    // First, add all documents to the corpus
    const textElements = elements.filter(el => el.type === 'text');
    textElements.forEach(element => {
      if (element.type === 'text') {
        const tokens = tokenizer.tokenize(element.text.toLowerCase());
        tfidf.addDocument(tokens);
      }
    });

    // Then compute TF-IDF vectors for each document
    const vectors: TfIdfVectors = {};
    textElements.forEach((element, docIndex) => {
      if (element.type === 'text') {
        const vector: { [term: string]: number } = {};
        const tokens = Array.from(new Set(tokenizer.tokenize(element.text.toLowerCase())));
        
        tokens.forEach(term => {
          const tfidfScore = tfidf.tfidf(term, docIndex);
          if (tfidfScore > 0) {
            vector[term] = tfidfScore;
          }
        });

        vectors[element.id] = vector;
      }
    });

    setTfIdfVectors(vectors);
  }, []);

  // Compute similarity between two elements using their TF-IDF vectors
  const computeSimilarity = useCallback((id1: string, id2: string): number => {
    const vector1 = tfIdfVectors[id1];
    const vector2 = tfIdfVectors[id2];
    if (!vector1 || !vector2) return 0;

    // Compute cosine similarity
    let dotProduct = 0;
    let norm1 = 0;
    let norm2 = 0;

    // Calculate dot product and norms
    Object.keys(vector1).forEach(term => {
      const v1 = vector1[term] || 0;
      const v2 = vector2[term] || 0;
      dotProduct += v1 * v2;
      norm1 += v1 * v1;
    });

    Object.keys(vector2).forEach(term => {
      const v2 = vector2[term] || 0;
      norm2 += v2 * v2;
    });

    // Return cosine similarity
    return dotProduct / (Math.sqrt(norm1) * Math.sqrt(norm2)) || 0;
  }, [tfIdfVectors]);

  // Update element colors based on selection and similarity
  const updateElementColors = useCallback((selectedId: string | null) => {
    if (!excalidrawRef.current) return;

    const updatedElements = elements.map(element => {
      if (element.type !== 'text') return element;

      // If no element is selected, reset all colors
      if (!selectedId) {
        return {
          ...element,
          strokeColor: DEFAULT_STROKE_COLOR
        };
      }

      // Don't change the selected element's color
      if (element.id === selectedId) {
        return element;
      }

      // Compute both tag-based and content-based similarity
      const hasSharedTag = hasSharedTags(selectedId, element.id);
      const contentSimilarity = computeSimilarity(selectedId, element.id);

      // Highlight elements that share tags or have high content similarity
      const shouldHighlight = hasSharedTag || contentSimilarity > 0.3;
      return {
        ...element,
        strokeColor: shouldHighlight ? HIGHLIGHT_STROKE_COLOR : DEFAULT_STROKE_COLOR,
        opacity: shouldHighlight ? 100 : Math.max(50, 100 * contentSimilarity)
      };
    });

    excalidrawRef.current.updateScene({
      elements: updatedElements
    });
  }, [elements, hasSharedTags, computeSimilarity]);

  // Update when text changes
  const onChange = useCallback(
    (elements: readonly ExcalidrawElement[], appState: AppState, files: BinaryFiles) => {
      setElements(elements);
      setAppState(appState);

      // Only compute TF-IDF if natural is initialized
      if (tokenizer && tfidf) {
        computeTfIdf(elements);
      }

      // Check for text changes in any elements
      elements.forEach(element => {
        if (element.type === 'text') {
          updateElementTags(element);
        }
      });

      // Update selected element
      const selectedElement = elements.find(el => appState.selectedElementIds[el.id]);
      const newSelectedId = selectedElement?.id || null;
      
      if (newSelectedId !== selectedId) {
        setSelectedId(newSelectedId);
      }
    },
    [updateElementTags, selectedId, computeTfIdf]
  );

  // Save canvas state to file (including TF-IDF vectors)
  const handleSave = useCallback(() => {
    const saveData: SaveData = {
      elements,
      tags: elementTags,
      tfIdf: tfIdfVectors
    };

    const blob = new Blob([JSON.stringify(saveData)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `excalidraw-tags-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }, [elements, elementTags, tfIdfVectors]);

  // Load canvas state from file (including TF-IDF vectors)
  const handleLoad = useCallback((event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file || !excalidrawRef.current) return;

    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const saveData: SaveData = JSON.parse(e.target?.result as string);
        
        // Update the canvas with loaded elements
        excalidrawRef.current?.updateScene({
          elements: saveData.elements
        });

        // Restore tags and TF-IDF vectors
        setElementTags(saveData.tags);
        setTfIdfVectors(saveData.tfIdf);
      } catch (error) {
        console.error('Error loading file:', error);
        alert('Error loading file. Please make sure it\'s a valid save file.');
      }
    };
    reader.readAsText(file);
    
    // Reset the input so the same file can be loaded again
    event.target.value = '';
  }, []);

  // Update colors whenever selection changes
  useEffect(() => {
    updateElementColors(selectedId);
  }, [selectedId, updateElementColors]);

  // Calculate pairwise similarities between all text elements
  const calculatePairwiseSimilarities = useCallback(() => {
    const textElements = elements.filter(el => el.type === 'text');
    const newSimilarities: SimilarityMatrix = {};

    textElements.forEach((el1, i) => {
      textElements.slice(i + 1).forEach(el2 => {
        const similarity = computeSimilarity(el1.id, el2.id);
        const pairKey = `${el1.id}-${el2.id}`;
        newSimilarities[pairKey] = similarity;
      });
    });

    setSimilarities(newSimilarities);
  }, [elements, computeSimilarity]);

  // Update similarities when TF-IDF vectors change
  useEffect(() => {
    calculatePairwiseSimilarities();
  }, [tfIdfVectors, calculatePairwiseSimilarities]);

  // Update createConnectionLines to include hover effects and animations
  const createConnectionLines = useCallback(() => {
    if (!excalidrawRef.current) return;

    const nonConnectionElements = elements.filter(el => !el.id.startsWith('connection-'));
    const newElements = [...nonConnectionElements];

    Object.entries(similarities).forEach(([pair, similarity]) => {
      if (similarity >= similarityThreshold) {
        const [id1, id2] = pair.split('-');
        const element1 = elements.find(el => el.id === id1);
        const element2 = elements.find(el => el.id === id2);

        if (element1 && element2) {
          const x1 = element1.x + (element1.width || 0) / 2;
          const y1 = element1.y + (element1.height || 0) / 2;
          const x2 = element2.x + (element2.width || 0) / 2;
          const y2 = element2.y + (element2.height || 0) / 2;

          // Check if either connected element is hovered
          const isHovered = hoveredElement === id1 || hoveredElement === id2;

          const connectionLine = {
            type: "line",
            id: `connection-${id1}-${id2}`,
            x: x1,
            y: y1,
            width: x2 - x1,
            height: y2 - y1,
            angle: 0,
            strokeColor: isHovered ? HOVER_CONNECTION_COLOR : CONNECTION_LINE_COLOR,
            backgroundColor: "transparent",
            fillStyle: "solid",
            strokeWidth: isHovered ? 3 : 2,
            strokeStyle: "solid",
            roughness: 0,
            opacity: Math.min(100, similarity * 100),
            groupIds: [],
            roundness: { type: 2 },
            seed: 1,
            version: 1,
            versionNonce: 0,
            isDeleted: false,
            boundElements: null,
            updated: Date.now(),
            link: null,
            locked: false,
            points: [[0, 0], [x2 - x1, y2 - y1]],
            startBinding: null,
            endBinding: null,
            startArrowhead: null,
            endArrowhead: null,
            frameId: null
          } as unknown as ExcalidrawLinearElement;

          newElements.push(connectionLine);
        }
      }
    });

    excalidrawRef.current.updateScene({
      elements: newElements
    });
  }, [elements, similarities, similarityThreshold, hoveredElement]);

  // Update connections when similarities or threshold changes
  useEffect(() => {
    createConnectionLines();
  }, [similarities, similarityThreshold, createConnectionLines]);

  // Add hover handlers
  const onPointerEnter = useCallback((element: ExcalidrawElement) => {
    if (element.type === 'text') {
      setHoveredElement(element.id);
    }
  }, []);

  const onPointerLeave = useCallback(() => {
    setHoveredElement(null);
  }, []);

  const addTextElement = useCallback(() => {
    const excalidrawAPI = excalidrawRef.current;
    if (!excalidrawAPI) return;

    // Get the current scroll position and zoom
    const appState = excalidrawAPI.getAppState();
    const { scrollX, scrollY, width, height, zoom } = appState;
    
    // Calculate center position in viewport
    const centerX = scrollX + width / (2 * zoom.value);
    const centerY = scrollY + height / (2 * zoom.value);

    const newElement = {
      type: "text",
      id: Math.random().toString(36).substr(2, 9),
      x: centerX,
      y: centerY,
      width: 100,
      height: 25,
      angle: 0,
      strokeColor: DEFAULT_STROKE_COLOR,
      backgroundColor: "transparent",
      fillStyle: "solid",
      strokeWidth: 1,
      strokeStyle: "solid",
      roughness: 1,
      opacity: 100,
      groupIds: [],
      roundness: null,
      seed: 1,
      version: 1,
      versionNonce: 0,
      isDeleted: false,
      boundElements: null,
      updated: Date.now(),
      link: null,
      locked: false,
      text: "New Text",
      fontSize: 20,
      fontFamily: 1,
      textAlign: "left",
      verticalAlign: "top",
      baseline: 22,
      containerId: null,
      originalText: "New Text",
      frameId: null,
      lineHeight: 1.25
    } as unknown as ExcalidrawTextElement;

    // Add the new element to the canvas
    excalidrawAPI.updateScene({
      elements: [...elements, newElement],
    });

    // Initialize tags for the new element
    updateElementTags(newElement);
  }, [elements, updateElementTags]);

  // Add search function
  const searchNotes = useCallback((query: string) => {
    if (!query.trim()) {
      setSearchResults([]);
      return;
    }

    const results = elements
      .filter(el => el.type === 'text')
      .filter(el => {
        const text = (el as ExcalidrawTextElement).text.toLowerCase();
        const tags = elementTags[el.id] || [];
        return text.includes(query.toLowerCase()) || 
               tags.some(tag => tag.toLowerCase().includes(query.toLowerCase()));
      })
      .map(el => el.id);

    setSearchResults(results);
  }, [elements, elementTags]);

  return (
    <div className="relative w-screen h-screen bg-gray-900">
      {/* Top Navigation Bar */}
      <div className="absolute top-0 left-0 right-0 h-16 bg-gray-900/95 border-b border-gray-800 flex items-center justify-between px-6 z-20">
        <div className="flex items-center space-x-4">
          <h1 className="text-xl font-semibold text-white">Spatial Notes</h1>
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2 bg-gray-800 rounded-lg px-4 py-2">
              <label className="text-sm text-gray-300">Connection Threshold:</label>
              <input
                type="range"
                min="0"
                max="1"
                step="0.1"
                value={similarityThreshold}
                onChange={(e) => setSimilarityThreshold(parseFloat(e.target.value))}
                className="w-24 accent-indigo-500"
              />
              <span className="text-sm text-gray-300">{(similarityThreshold * 100).toFixed(0)}%</span>
            </div>
            <div className="relative">
              <input
                type="text"
                placeholder="Search notes..."
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  searchNotes(e.target.value);
                }}
                className="w-64 px-4 py-2 bg-gray-800 text-gray-200 rounded-lg border border-gray-700 focus:border-indigo-500 focus:outline-none"
              />
              {searchResults.length > 0 && (
                <div className="absolute top-full left-0 w-full mt-2 bg-gray-800 rounded-lg border border-gray-700 shadow-xl">
                  {searchResults.map(id => {
                    const element = elements.find(el => el.id === id);
                    if (!element || element.type !== 'text') return null;
                    return (
                      <button
                        key={id}
                        onClick={() => {
                          setSelectedId(id);
                          setSearchQuery('');
                          setSearchResults([]);
                          if (excalidrawRef.current) {
                            excalidrawRef.current.updateScene({
                              appState: {
                                ...excalidrawRef.current.getAppState(),
                                scrollToContent: true
                              }
                            });
                          }
                        }}
                        className="w-full px-4 py-2 text-left hover:bg-gray-700 text-gray-300"
                      >
                        <span className="block truncate">{(element as ExcalidrawTextElement).text}</span>
                        {elementTags[id]?.length > 0 && (
                          <div className="flex flex-wrap gap-1 mt-1">
                            {elementTags[id].map(tag => (
                              <span key={tag} className="px-2 py-0.5 bg-gray-700 rounded-full text-xs text-indigo-300">
                                #{tag}
                              </span>
                            ))}
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
        <div className="flex items-center space-x-3">
          <button
            onClick={() => fileInputRef.current?.click()}
            className="px-4 py-2 bg-gray-800 text-gray-200 rounded-lg hover:bg-gray-700 transition-colors flex items-center space-x-2"
          >
            <span>Load</span>
          </button>
          <button
            onClick={handleSave}
            className="px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition-colors flex items-center space-x-2"
          >
            <span>Save</span>
          </button>
          <button
            onClick={addTextElement}
            className="px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 transition-colors flex items-center space-x-2"
          >
            <span>Add Note</span>
          </button>
        </div>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept=".json"
        onChange={handleLoad}
        className="hidden"
      />
      
      {/* Left Sidebar - Tags and Similarities */}
      <div className="absolute top-20 left-4 z-10 w-72 bg-gray-900/95 rounded-lg border border-gray-800 shadow-xl">
        <div className="p-4">
          <h3 className="text-lg font-medium text-white mb-4">Connected Notes</h3>
          {Object.entries(elementTags).map(([elementId, tags]) => (
            <div key={elementId} className="mb-4 bg-gray-800/50 rounded-lg p-3">
              <span className={`text-sm ${selectedId === elementId ? 'text-indigo-400 font-medium' : 'text-gray-400'}`}>
                Note {elementId.slice(0, 4)}
              </span>
              <div className="flex flex-wrap gap-1 mt-2">
                {tags.map(tag => (
                  <span 
                    key={tag} 
                    className={`px-2 py-1 rounded-full text-xs ${
                      selectedId === elementId 
                        ? 'bg-indigo-500/20 text-indigo-300' 
                        : 'bg-gray-700/50 text-gray-300'
                    }`}
                  >
                    #{tag}
                  </span>
                ))}
              </div>
              {selectedId && selectedId !== elementId && (
                <div className="text-xs text-indigo-300 mt-2 flex items-center">
                  <div className="w-full bg-gray-700 rounded-full h-1.5">
                    <div 
                      className="bg-indigo-500 h-1.5 rounded-full" 
                      style={{ width: `${computeSimilarity(selectedId, elementId) * 100}%` }}
                    />
                  </div>
                  <span className="ml-2">{(computeSimilarity(selectedId, elementId) * 100).toFixed(0)}%</span>
                </div>
              )}
            </div>
          ))}

          {Object.keys(similarities).length > 0 && (
            <div className="mt-6">
              <h3 className="text-lg font-medium text-white mb-3">Connections Map</h3>
              <div className="space-y-2 bg-gray-800/50 rounded-lg p-3">
                {Object.entries(similarities).map(([pair, similarity]) => {
                  const [id1, id2] = pair.split('-');
                  return similarity >= similarityThreshold ? (
                    <div key={pair} className="flex items-center justify-between text-sm">
                      <span className="text-gray-400">{id1.slice(0, 4)} ↔ {id2.slice(0, 4)}</span>
                      <div className="flex items-center">
                        <div className="w-24 bg-gray-700 rounded-full h-1 mr-2">
                          <div 
                            className="bg-indigo-500 h-1 rounded-full" 
                            style={{ width: `${similarity * 100}%` }}
                          />
                        </div>
                        <span className="text-gray-400">{(similarity * 100).toFixed(0)}%</span>
                      </div>
                    </div>
                  ) : null;
                })}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Main Canvas */}
      <div className="h-screen w-screen pt-16">
        <Excalidraw
          onChange={onChange}
          onPointerEnter={onPointerEnter}
          onPointerLeave={onPointerLeave}
          initialData={{
            elements: elements,
            appState: {
              ...appState,
              theme: 'dark',
              viewBackgroundColor: '#111827'
            },
          }}
          theme="dark"
          viewModeEnabled={false}
          zenModeEnabled={false}
          gridModeEnabled={false}
        />
      </div>
    </div>
  );
} 