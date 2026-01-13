import React, { useCallback, useEffect, useRef, useState } from "react";
import ReactFlow, {
  addEdge,
  useNodesState,
  useEdgesState,
  Controls,
  MiniMap,
  Background,
  Node,
  Edge,
  Connection,
  useReactFlow,
  XYPosition,
  NodeChange,
  SelectionMode,
  BackgroundVariant,
  Viewport,
  getConnectedEdges,
  isNode,
  Position,
  ConnectionMode,
  OnConnectStart,
  OnConnectEnd,
  NodeDragHandler,
  OnConnect,
  ConnectionLineComponentProps,
  MarkerType,
  Panel
} from "reactflow";
import "reactflow/dist/style.css";

import CustomNode from "./CustomNode";
import useCustomSelection from "../hooks/useCustomSelection";
import { clusterNodes, semanticSearch, extractEntities, TopicGroup, SearchResult, Entity } from '@/utils/advanced-features';
import { FEATURES, MOCK_DATA } from '@/config/features';

interface HistoryState {
  nodes: Node[];
  edges: Edge[];
}

interface FlowProps {
  nodeEmbeddings: { [id: string]: number[] };
  findSimilarNodes: (targetEmbedding: number[], threshold?: number) => string[];
  createEmbedding: (text: string) => Promise<number[]>;
}

const nodeTypes = {
  custom: CustomNode,
};

export default function Flow({ nodeEmbeddings, findSimilarNodes, createEmbedding }: FlowProps) {
  const [nodes, setNodes, onNodesChange] = useNodesState([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState([]);
  const { setCenter, getNodes, getEdges, getViewport, getNode, setViewport, screenToFlowPosition } = useReactFlow();
  const [similarityThreshold, setSimilarityThreshold] = useState(0.7);
  
  // History management
  const historyRef = useRef<HistoryState[]>([]);
  const currentIndexRef = useRef<number>(-1);
  const isUndoingRef = useRef(false);
  const isProgrammaticChangeRef = useRef(false);
  
  // Track previous node contents for content change detection
  const prevNodeContentsRef = useRef<{[id: string]: string}>({});

  // Add connection cooldown to prevent accidental node creation
  const [connectionCooldown, setConnectionCooldown] = useState(false);
  const connectionCooldownTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  // Add to existing state declarations
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<SearchResult[]>([]);
  const [clusters, setClusters] = useState<TopicGroup[]>([]);
  const [entities, setEntities] = useState<{[nodeId: string]: Entity[]}>({});
  const searchInputRef = useRef<HTMLInputElement>(null);
  
  // Settings panel state
  const [isSettingsPanelVisible, setIsSettingsPanelVisible] = useState(false);
  const [connectionRadius, setConnectionRadius] = useState(800);
  const [autoConnectMode, setAutoConnectMode] = useState(true);

  // Add viewport state
  const [viewport, setViewportState] = useState({ x: 0, y: 0, zoom: 1 });
  
  // Track expanded node
  const [expandedNodeId, setExpandedNodeId] = useState<string | null>(null);
  const previousViewportRef = useRef({ x: 0, y: 0, zoom: 1 });

  // Custom selection hook
  const customSelection = useCustomSelection();

  // Add connection state with proper types
  interface ConnectionStartHandle {
    nodeId: string;
    handleType: 'source' | 'target';
  }
  
  const [connectionStartHandle, setConnectionStartHandle] = useState<ConnectionStartHandle | null>(null);

  // Change from ref to state to ensure re-rendering
  const [isConnecting, setIsConnecting] = useState(false);

  // Add a new ref to track connection start position
  const connectionStartPositionRef = useRef<{ x: number, y: number } | null>(null);

  // Add connection state management
  const [connectionMode, setConnectionMode] = useState<'connect' | 'node'>('connect');
  const [showConnectionTooltip, setShowConnectionTooltip] = useState(false);
  const connectionTooltipTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const connectionTooltipPositionRef = useRef<{ x: number, y: number } | null>(null);
  
  // Add a ref to track programmatic connections
  const isCreatingConnectionRef = useRef(false);

  // Add searchNotes function
  const searchNotes = useCallback(async (query: string) => {
    if (!query.trim()) {
      setSearchResults([]);
      return;
    }

    try {
      // Use semantic search from advanced-features
      const results = await semanticSearch(
        query,
        nodes,
        nodeEmbeddings,
        createEmbedding,
        5 // Show top 5 results
      );
      setSearchResults(results);
    } catch (error) {
      console.error('Error searching notes:', error);
      setSearchResults([]);
    }
  }, [nodes, nodeEmbeddings, createEmbedding]);

  // Update node embeddings when content changes
  useEffect(() => {
    async function updateNodeEmbeddings() {
      if (!FEATURES.USE_OPENAI_API) {
        // Use mock embeddings when API is disabled
        for (const node of nodes) {
          if (node.data?.content?.trim() && !nodeEmbeddings[node.id]) {
            nodeEmbeddings[node.id] = MOCK_DATA.embedding;
          }
        }
        return;
      }

      for (const node of nodes) {
        if (node.data?.content?.trim() && !nodeEmbeddings[node.id]) {
          nodeEmbeddings[node.id] = await createEmbedding(node.data.content);
          console.log(`Created embedding for node ${node.id}`);
        }
      }
    }
    
    updateNodeEmbeddings();
  }, [nodes, nodeEmbeddings, createEmbedding]);

  // Find and suggest connections based on embeddings
  const suggestConnections = useCallback(async (nodeId: string) => {
    const node = nodes.find(n => n.id === nodeId);
    if (!node?.data?.content?.trim()) return;
    
    if (!FEATURES.USE_OPENAI_API) {
      // Skip connection suggestions when API is disabled
      return;
    }
    
    // Create or update embedding
    const content = node.data.content.trim();
    const prevContent = prevNodeContentsRef.current[nodeId] || '';
    const needsUpdate = !nodeEmbeddings[nodeId] || prevContent !== content;
    
    if (needsUpdate) {
      nodeEmbeddings[nodeId] = await createEmbedding(content);
      prevNodeContentsRef.current[nodeId] = content;
      console.log(`${nodeEmbeddings[nodeId] ? 'Updated' : 'Created'} embedding for node ${nodeId}`);
    }
    
    // Find similar nodes
    const similarNodeIds = findSimilarNodes(nodeEmbeddings[nodeId], similarityThreshold);
    
    // Skip self from results
    const filteredSimilarNodeIds = similarNodeIds.filter(id => id !== nodeId);
    
    // Highlight similar nodes (visual feedback)
    setNodes(current => 
      current.map(n => 
        filteredSimilarNodeIds.includes(n.id) 
          ? { ...n, style: { ...n.style, boxShadow: '0 0 10px rgba(255, 255, 255, 0.5)' } }
          : n
      )
    );
    
    // Optionally suggest or create connections automatically
    if (filteredSimilarNodeIds.length > 0) {
      console.log(`Node ${nodeId} is similar to: ${filteredSimilarNodeIds.join(', ')}`);
      
      const existingEdges = getEdges();
      const newEdges: Edge[] = [];
      
      filteredSimilarNodeIds.forEach(targetId => {
        const connectionExists = existingEdges.some(
          edge => 
            (edge.source === nodeId && edge.target === targetId) || 
            (edge.source === targetId && edge.target === nodeId)
        );
        
        if (!connectionExists) {
          newEdges.push({
            id: `e-${nodeId}-${targetId}`,
            source: nodeId,
            target: targetId,
            style: { stroke: 'rgba(255, 255, 255, 0.4)', strokeWidth: 2 },
            animated: true,
          });
        }
      });
      
      if (newEdges.length > 0) {
        setEdges(eds => [...eds, ...newEdges.map(edge => ({
          ...edge,
          style: { stroke: 'rgba(255, 255, 255, 0.4)', strokeWidth: 2 },
          animated: true,
        }))]);
      }
    }
  }, [nodes, nodeEmbeddings, findSimilarNodes, similarityThreshold, setNodes, getEdges, setEdges, createEmbedding, prevNodeContentsRef]);

  // Custom nodes change handler to intercept deletions
  const handleNodesChange = useCallback((changes: NodeChange[]) => {
    // Skip our custom handling if this is a programmatic change we initiated
    if (isProgrammaticChangeRef.current) {
      onNodesChange(changes);
      return;
    }
    
    // Filter the changes to only allow position changes for selected nodes
    const filteredChanges = changes.filter(change => {
      // If it's a position change
      if (change.type === 'position') {
        // Find the node
        const node = nodes.find(n => n.id === change.id);
        // Only allow position changes for selected nodes
        return node?.selected === true;
      }
      // Allow all other types of changes
      return true;
    });
    
    // Check for deletion operations
    const deletions = filteredChanges.filter(change => change.type === 'remove');
    
    if (deletions.length > 0) {
      // Process each deletion individually
      for (const deletion of deletions) {
        const nodeToDelete = nodes.find(n => n.id === deletion.id);
        if (!nodeToDelete) continue;

        // If node has content, confirm deletion
        if (nodeToDelete.data?.content?.trim()) {
          const confirmed = window.confirm(
            "This node contains text. Are you sure you want to delete it?"
          );
          
          if (!confirmed) {
            // Cancel the entire change operation
            return;
          }
        }
      }
      
      // If all deletions are confirmed, process normally
      onNodesChange(filteredChanges);
    } else {
      // Non-deletion changes, process normally
      onNodesChange(filteredChanges);
    }
  }, [nodes, onNodesChange]);

  // Global keyboard event handler for Delete key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Skip if in text input
      if (e.target instanceof HTMLTextAreaElement || 
          e.target instanceof HTMLInputElement) {
        return;
      }

      // Handle Delete key press
      if (e.key === 'Delete') {
        e.preventDefault();
        e.stopPropagation();
        
        // Get selected nodes - only process one at a time for consistency
        const selectedNode = getNodes().find(node => node.selected);
        if (!selectedNode) return;
        
        // If node has content, confirm deletion
        if (selectedNode.data?.content?.trim()) {
          const confirmed = window.confirm(
            `This node contains text. Are you sure you want to delete it?`
          );
          
          // If not confirmed, don't do anything
          if (!confirmed) return;
        }
        
        // Delete the node
        setNodes(nodes => nodes.filter(node => node.id !== selectedNode.id));
        
        // Delete connected edges in a separate operation
        setEdges(edges => edges.filter(edge => 
          edge.source !== selectedNode.id && edge.target !== selectedNode.id
        ));
      }
    };
    
    window.addEventListener('keydown', handleKeyDown, { capture: true });
    
    return () => {
      window.removeEventListener('keydown', handleKeyDown, { capture: true });
    };
  }, [getNodes, setNodes, setEdges]);

  // Save current state to history
  const saveToHistory = useCallback((nodes: Node[], edges: Edge[]) => {
    if (isUndoingRef.current) return;

    const newState = { 
      nodes: nodes.map(node => ({...node})), 
      edges: edges.map(edge => ({...edge}))
    };
    
    // If we're not at the end of the history, remove future states
    if (currentIndexRef.current < historyRef.current.length - 1) {
      historyRef.current = historyRef.current.slice(0, currentIndexRef.current + 1);
    }
    
    historyRef.current.push(newState);
    currentIndexRef.current++;

    // Limit history size to prevent memory issues
    if (historyRef.current.length > 50) {
      historyRef.current.shift();
      currentIndexRef.current--;
    }
  }, []);

  // Handle undo/redo keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      // Check if we're in an input field
      if (event.target instanceof HTMLTextAreaElement || 
          event.target instanceof HTMLInputElement) {
        return;
      }

      // Undo: Ctrl/Cmd + Z
      if ((event.ctrlKey || event.metaKey) && !event.shiftKey && event.key.toLowerCase() === 'z') {
        event.preventDefault();
        event.stopPropagation();
        
        if (currentIndexRef.current > 0) {
          isUndoingRef.current = true;
          currentIndexRef.current--;
          const previousState = historyRef.current[currentIndexRef.current];
          setNodes([...previousState.nodes]);
          setEdges([...previousState.edges]);
          setTimeout(() => {
            isUndoingRef.current = false;
          }, 0);
        }
      }
      
      // Redo: Ctrl/Cmd + Shift + Z or Ctrl/Cmd + Y
      if (((event.ctrlKey || event.metaKey) && event.shiftKey && event.key.toLowerCase() === 'z') ||
          ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'y')) {
        event.preventDefault();
        event.stopPropagation();
        
        if (currentIndexRef.current < historyRef.current.length - 1) {
          isUndoingRef.current = true;
          currentIndexRef.current++;
          const nextState = historyRef.current[currentIndexRef.current];
          setNodes([...nextState.nodes]);
          setEdges([...nextState.edges]);
          setTimeout(() => {
            isUndoingRef.current = false;
          }, 0);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [setNodes, setEdges]);

  // Save state to history when nodes or edges change
  useEffect(() => {
    if (!isUndoingRef.current) {
      saveToHistory(nodes, edges);
    }
  }, [nodes, edges, saveToHistory]);

  // Handle the start of a connection
  const onConnectStart: OnConnectStart = useCallback((event, { nodeId, handleType }) => {
    if (nodeId && (handleType === 'source' || handleType === 'target')) {
      setConnectionStartHandle({ nodeId, handleType });
      // Add connecting class to the ReactFlow container
      const reactFlowEl = document.querySelector('.react-flow');
      if (reactFlowEl) {
        reactFlowEl.classList.add('connecting');
      }
      // Set connecting flag to true
      setIsConnecting(true);
      
      // Store the starting position of the connection
      if (event && ('clientX' in event)) {
        const reactFlowBounds = reactFlowEl?.getBoundingClientRect();
        if (reactFlowBounds) {
          // Convert screen coordinates to flow coordinates
          const position = screenToFlowPosition({
            x: event.clientX,
            y: event.clientY
          });
          connectionStartPositionRef.current = position;
        }
      }
    }
  }, [screenToFlowPosition]);

  // Move onConnectEnd to after getSmartConnectionHandles and onConnect declarations

  // Function to get closest handle on a node based on position
  const getClosestHandle = useCallback((node: Node, position: XYPosition): 'top' | 'right' | 'bottom' | 'left' => {
    if (!node.width || !node.height) return 'top';
    
    const nodeCenter = {
      x: node.position.x + node.width / 2,
      y: node.position.y + node.height / 2
    };
    
    const topHandlePoint = {
      x: nodeCenter.x,
      y: node.position.y
    };
    
    const rightHandlePoint = {
      x: node.position.x + node.width,
      y: nodeCenter.y
    };
    
    const bottomHandlePoint = {
      x: nodeCenter.x,
      y: node.position.y + node.height
    };
    
    const leftHandlePoint = {
      x: node.position.x,
      y: nodeCenter.y
    };
    
    // Calculate distances to each handle
    const distanceToTop = Math.sqrt(
      Math.pow(position.x - topHandlePoint.x, 2) + 
      Math.pow(position.y - topHandlePoint.y, 2)
    );
    
    const distanceToRight = Math.sqrt(
      Math.pow(position.x - rightHandlePoint.x, 2) + 
      Math.pow(position.y - rightHandlePoint.y, 2)
    );
    
    const distanceToBottom = Math.sqrt(
      Math.pow(position.x - bottomHandlePoint.x, 2) + 
      Math.pow(position.y - bottomHandlePoint.y, 2)
    );
    
    const distanceToLeft = Math.sqrt(
      Math.pow(position.x - leftHandlePoint.x, 2) + 
      Math.pow(position.y - leftHandlePoint.y, 2)
    );
    
    // Find the handle with the minimum distance
    const minDistance = Math.min(distanceToTop, distanceToRight, distanceToBottom, distanceToLeft);
    
    if (minDistance === distanceToTop) return 'top';
    if (minDistance === distanceToRight) return 'right';
    if (minDistance === distanceToBottom) return 'bottom';
    return 'left';
  }, []);

  // Function to determine the most aesthetically pleasing connection points
  const getSmartConnectionHandles = useCallback((sourceNode: Node, targetNode: Node): { 
    sourceHandle: string, 
    targetHandle: string 
  } => {
    if (!sourceNode.width || !sourceNode.height || !targetNode.width || !targetNode.height) {
      return { sourceHandle: 'bottom-source', targetHandle: 'top-target' };
    }
    
    // Calculate the centers of both nodes
    const sourceCenter = {
      x: sourceNode.position.x + sourceNode.width / 2,
      y: sourceNode.position.y + sourceNode.height / 2
    };
    
    const targetCenter = {
      x: targetNode.position.x + targetNode.width / 2,
      y: targetNode.position.y + targetNode.height / 2
    };
    
    // Calculate angle between nodes
    const dx = targetCenter.x - sourceCenter.x;
    const dy = targetCenter.y - sourceCenter.y;
    const angle = Math.atan2(dy, dx) * (180 / Math.PI);
    
    // Determine best handles based on angle
    let sourcePos, targetPos;
    
    // Right side of source node
    if (angle > -45 && angle <= 45) {
      sourcePos = 'right';
      targetPos = 'left';
    } 
    // Bottom side of source node
    else if (angle > 45 && angle <= 135) {
      sourcePos = 'bottom';
      targetPos = 'top';
    } 
    // Left side of source node
    else if ((angle > 135 && angle <= 180) || (angle >= -180 && angle <= -135)) {
      sourcePos = 'left';
      targetPos = 'right';
    } 
    // Top side of source node
    else {
      sourcePos = 'top';
      targetPos = 'bottom';
    }
    
    // Check if nodes are far apart enough (minimum distance to use sides)
    const distance = Math.sqrt(dx * dx + dy * dy);
    const minDistanceForSides = Math.max(sourceNode.width, sourceNode.height, targetNode.width, targetNode.height) * 1.5;
    
    // If nodes are close, prefer top/bottom connections for cleaner appearance
    if (distance < minDistanceForSides) {
      // If source is mostly above target, connect bottom-to-top
      if (sourceCenter.y < targetCenter.y) {
        sourcePos = 'bottom';
        targetPos = 'top';
      } 
      // If source is mostly below target, connect top-to-bottom
      else {
        sourcePos = 'top';
        targetPos = 'bottom';
      }
    }
    
    // Return the handle IDs based on positions
    return {
      sourceHandle: `${sourcePos}-source`,
      targetHandle: `${targetPos}-target`
    };
  }, []);

  // Custom connection line component for better UX during connection
  const CustomConnectionLine = useCallback(({
    fromNode,
    fromHandle,
    fromX,
    fromY,
    toX,
    toY,
    connectionLineStyle,
  }: ConnectionLineComponentProps) => {
    // Determine start position
    let startX = fromX;
    let startY = fromY;
    
    // Find the pointed node at the current mouse position
    const targetNodeAtPosition = nodes.find((n) => {
      if (!n.width || !n.height) return false;
      
      // Check if mouse position is within node bounds
      return (
        toX >= n.position.x &&
        toX <= n.position.x + n.width &&
        toY >= n.position.y &&
        toY <= n.position.y + n.height
      );
    });
    
    // Determine end position
    let endX = toX;
    let endY = toY;
    
    if (targetNodeAtPosition && typeof fromNode === 'string') {
      // If smart connection is enabled, use the getSmartConnectionHandles function
      if (autoConnectMode) {
        const sourceNode = getNodes().find(node => node.id === fromNode);
        if (sourceNode) {
          const smartHandles = getSmartConnectionHandles(sourceNode, targetNodeAtPosition);
          
          // Get source handle position
          const sourceHandleId = smartHandles.sourceHandle;
          const sourcePos = sourceHandleId.split('-')[0]; // 'top', 'right', 'bottom', or 'left'
          
          if (sourcePos === 'top') {
            startX = sourceNode.position.x + (sourceNode.width || 0) / 2;
            startY = sourceNode.position.y;
          } else if (sourcePos === 'right') {
            startX = sourceNode.position.x + (sourceNode.width || 0);
            startY = sourceNode.position.y + (sourceNode.height || 0) / 2;
          } else if (sourcePos === 'bottom') {
            startX = sourceNode.position.x + (sourceNode.width || 0) / 2;
            startY = sourceNode.position.y + (sourceNode.height || 0);
          } else if (sourcePos === 'left') {
            startX = sourceNode.position.x;
            startY = sourceNode.position.y + (sourceNode.height || 0) / 2;
          }
          
          // Get target handle position
          const targetHandleId = smartHandles.targetHandle;
          const targetPos = targetHandleId.split('-')[0]; // 'top', 'right', 'bottom', or 'left'
          
          if (targetPos === 'top') {
            endX = targetNodeAtPosition.position.x + (targetNodeAtPosition.width || 0) / 2;
            endY = targetNodeAtPosition.position.y;
          } else if (targetPos === 'right') {
            endX = targetNodeAtPosition.position.x + (targetNodeAtPosition.width || 0);
            endY = targetNodeAtPosition.position.y + (targetNodeAtPosition.height || 0) / 2;
          } else if (targetPos === 'bottom') {
            endX = targetNodeAtPosition.position.x + (targetNodeAtPosition.width || 0) / 2;
            endY = targetNodeAtPosition.position.y + (targetNodeAtPosition.height || 0);
          } else if (targetPos === 'left') {
            endX = targetNodeAtPosition.position.x;
            endY = targetNodeAtPosition.position.y + (targetNodeAtPosition.height || 0) / 2;
          }
        }
      } else {
        // Use the original closest handle approach if smart connection is disabled
        const closestHandle = getClosestHandle(targetNodeAtPosition, { x: toX, y: toY });
        
        // Adjust end point to the handle position
        if (closestHandle === 'top') {
          endX = targetNodeAtPosition.position.x + (targetNodeAtPosition.width || 0) / 2;
          endY = targetNodeAtPosition.position.y;
        } else if (closestHandle === 'right') {
          endX = targetNodeAtPosition.position.x + (targetNodeAtPosition.width || 0);
          endY = targetNodeAtPosition.position.y + (targetNodeAtPosition.height || 0) / 2;
        } else if (closestHandle === 'bottom') {
          endX = targetNodeAtPosition.position.x + (targetNodeAtPosition.width || 0) / 2;
          endY = targetNodeAtPosition.position.y + (targetNodeAtPosition.height || 0);
        } else if (closestHandle === 'left') {
          endX = targetNodeAtPosition.position.x;
          endY = targetNodeAtPosition.position.y + (targetNodeAtPosition.height || 0) / 2;
        }
      }
    }
    
    // Calculate control points for a smooth curve
    const midX = (startX + endX) / 2;
    const midY = (startY + endY) / 2;
    
    // Create path for the connection line
    const path = `M${startX},${startY} C${midX},${startY} ${midX},${endY} ${endX},${endY}`;
    
    return (
      <g>
        <path
          fill="none"
          stroke="rgba(255, 255, 255, 0.4)"
          strokeWidth={1.5}
          className="animated"
          d={path}
          style={connectionLineStyle}
        />
      </g>
    );
  }, [nodes, getClosestHandle, autoConnectMode, getNodes, getSmartConnectionHandles]);

  // Check if a connection is valid
  const isValidConnection = useCallback((connection: Connection): boolean => {
    const { source, target, sourceHandle, targetHandle } = connection;
    
    // Prevent self-connections
    if (source === target) {
      return false;
    }
    
    // Check for existing connections between these nodes (regardless of handle)
    const connectionExists = edges.some(
      (e) => 
        (e.source === source && e.target === target) || 
        (e.source === target && e.target === source)
    );
    
    // Log connection attempt for debugging
    console.log("Connection validation:", { 
      source, 
      target, 
      sourceHandle, 
      targetHandle, 
      exists: connectionExists 
    });
    
    return !connectionExists;
  }, [edges]);

  // Add a ref for the preview node
  const previewNodeRef = useRef<Node | null>(null);
  
  // Add a ref to track recently created connections to prevent duplicates
  const recentConnectionsRef = useRef<Set<string>>(new Set());

  // Helper function to check if a connection already exists or was recently created
  const isConnectionDuplicate = useCallback((source: string, target: string) => {
    // Check if connection exists in edges
    const existsInEdges = edges.some(edge => 
      (edge.source === source && edge.target === target) ||
      (edge.source === target && edge.target === source)
    );
    
    if (existsInEdges) return true;
    
    // Check if connection was recently created (might not be in edges state yet)
    const connectionKey1 = `${source}-${target}`;
    const connectionKey2 = `${target}-${source}`;
    
    return recentConnectionsRef.current.has(connectionKey1) || 
           recentConnectionsRef.current.has(connectionKey2);
  }, [edges]);
  
  // Function to record a connection as recently created
  const recordRecentConnection = useCallback((source: string, target: string) => {
    const connectionKey = `${source}-${target}`;
    recentConnectionsRef.current.add(connectionKey);
    
    // Remove from recent connections after 500ms to allow for new connections later
    setTimeout(() => {
      recentConnectionsRef.current.delete(connectionKey);
    }, 500);
  }, []);

  // Handle connection creation
  const onConnect = useCallback(
    (params: Connection | Edge) => {
      // Skip if this is a programmatic connection from onConnectEnd
      if (isCreatingConnectionRef.current) {
        console.log("Skipping duplicate connection from ReactFlow's internal handler");
        return;
      }
      
      // This function is now only used for programmatic connections
      // All user-initiated connections are handled in onConnectEnd
      
      // Prevent connections in node mode
      if (connectionMode === 'node') {
        console.log("Connection prevented - currently in node mode");
        return;
      }

      // Get source and target nodes
      const source = params.source || '';
      const target = params.target || '';
      
      if (!source || !target) {
        console.log("Connection failed - invalid source or target");
        return;
      }
      
      // Check if connection already exists or was recently created
      if (isConnectionDuplicate(source, target)) {
        console.log("Connection already exists or was recently created - not creating duplicate");
        return;
      }
      
      const sourceNode = getNode(source);
      const targetNode = getNode(target);

      if (!sourceNode || !targetNode) {
        console.log("Connection failed - source or target node not found");
        return;
      }

      // Determine smart connection handles if auto-connect is enabled
      let sourceHandle = params.sourceHandle;
      let targetHandle = params.targetHandle;

      if (autoConnectMode && (!sourceHandle || !targetHandle)) {
        const smartHandles = getSmartConnectionHandles(sourceNode, targetNode);
        sourceHandle = smartHandles.sourceHandle;
        targetHandle = smartHandles.targetHandle;
      }

      // Create the edge with styling
      const newEdge = {
        ...params,
        source, // Ensure source is not null
        target, // Ensure target is not null
        sourceHandle,
        targetHandle,
        id: `edge-${source}-${target}-${Date.now()}`, // Keep unique ID with timestamp
        type: 'buttonedge', // Restore original edge type
        markerEnd: {
          type: MarkerType.ArrowClosed,
          width: 20,
          height: 20,
          color: '#cccccc',
        },
        style: {
          strokeWidth: 2,
          stroke: '#cccccc', // Restore original color
        },
      };
      
      // Record this connection to prevent duplicates
      recordRecentConnection(source, target);
      
      // Add the edge to the graph directly instead of using addEdge
      setEdges((eds) => [...eds, newEdge as Edge]);
    },
    [connectionMode, getNode, getSmartConnectionHandles, autoConnectMode, setEdges, isConnectionDuplicate, recordRecentConnection]
  );

  // Add CSS to the document to style nodes based on mode
  useEffect(() => {
    // Create a style element if it doesn't exist
    let styleEl = document.getElementById('connection-mode-styles');
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = 'connection-mode-styles';
      document.head.appendChild(styleEl);
    }
    
    // Define CSS rules for different modes
    styleEl.textContent = `
      /* Node mode styles */
      .react-flow.mode-node .react-flow__handle {
        /* Make handles visible but with different styling in node mode */
        opacity: 0.7 !important;
        cursor: crosshair !important;
        /* Allow pointer events for dragging */
        pointer-events: all !important;
      }
      
      /* Hide connection line in node mode */
      .react-flow.mode-node .react-flow__connection-path {
        opacity: 0 !important;
      }
      
      /* Hide connection line in node mode */
      .react-flow.mode-node .react-flow__connection {
        pointer-events: none !important;
      }
      
      /* Connect mode styles */
      .react-flow.mode-connect .react-flow__handle {
        opacity: 1 !important;
        cursor: crosshair !important;
      }
      
      /* Ensure nodes are still movable in both modes */
      .react-flow.mode-node .react-flow__node {
        cursor: move !important;
        pointer-events: all !important;
      }
      
      /* Node preview styles */
      .node-preview {
        position: absolute;
        width: 240px;
        height: 150px;
        background-color: rgba(17, 17, 17, 0.6);
        border: 1px dashed rgba(255, 255, 255, 0.3);
        border-radius: 12px;
        pointer-events: none;
        z-index: 5;
        display: flex;
        align-items: center;
        justify-content: center;
        color: rgba(255, 255, 255, 0.5);
        font-style: italic;
        font-size: 14px;
      }
    `;
    
    // Clean up on unmount
    return () => {
      if (styleEl && styleEl.parentNode) {
        styleEl.parentNode.removeChild(styleEl);
      }
    };
  }, []);

  // Handle mouse move during connection to show tooltip for switching modes
  useEffect(() => {
    const handleMouseMove = (event: MouseEvent) => {
      // Only process if we're in connection mode
      if (isConnecting && connectionStartHandle) {
        const reactFlowEl = document.querySelector('.react-flow');
        if (!reactFlowEl) return;
        
        const reactFlowBounds = reactFlowEl.getBoundingClientRect();
        const position = screenToFlowPosition({
          x: event.clientX,
          y: event.clientY
        });
        
        // Store the current mouse position for the tooltip
        connectionTooltipPositionRef.current = position;
        
        // Check if mouse is over any existing node
        let isOverNode = false;
        for (const node of nodes) {
          // Skip the source node
          if (node.id === connectionStartHandle.nodeId) continue;
          
          const nodeWidth = node.width || 240;
          const nodeHeight = node.height || 150;
          const bufferSize = 20;
          
          if (
            position.x >= node.position.x - bufferSize &&
            position.x <= node.position.x + nodeWidth + bufferSize &&
            position.y >= node.position.y - bufferSize &&
            position.y <= node.position.y + nodeHeight + bufferSize
          ) {
            isOverNode = true;
            break;
          }
        }
        
        // Show node preview in node mode when not over an existing node
        if (connectionMode === 'node' && !isOverNode) {
          // Remove existing preview if it exists
          const existingPreview = document.querySelector('.node-preview');
          if (existingPreview) {
            existingPreview.remove();
          }
          
          // Create a preview element
          const previewEl = document.createElement('div');
          previewEl.className = 'node-preview';
          previewEl.textContent = 'New node';
          
          // Position the preview
          const nodeWidth = 240;
          const nodeHeight = 150;
          
          // Position the preview element at the mouse position
          // We'll use the reactFlowBounds to position it relative to the flow
          previewEl.style.left = `${event.clientX - reactFlowBounds.left - nodeWidth / 2}px`;
          previewEl.style.top = `${event.clientY - reactFlowBounds.top - nodeHeight / 2}px`;
          
          // Add to the ReactFlow container
          reactFlowEl.appendChild(previewEl);
        } else {
          // Remove preview if not in node mode or over an existing node
          const existingPreview = document.querySelector('.node-preview');
          if (existingPreview) {
            existingPreview.remove();
          }
        }
        
        // Show tooltip after a short delay if still connecting
        if (!connectionTooltipTimeoutRef.current && !showConnectionTooltip) {
          connectionTooltipTimeoutRef.current = setTimeout(() => {
            setShowConnectionTooltip(true);
            connectionTooltipTimeoutRef.current = null;
          }, 500);
        }
      } else {
        // Remove preview if not connecting
        const existingPreview = document.querySelector('.node-preview');
        if (existingPreview) {
          existingPreview.remove();
        }
      }
    };
    
    // Add event listener
    document.addEventListener('mousemove', handleMouseMove);
    
    // Clean up
    return () => {
      document.removeEventListener('mousemove', handleMouseMove);
      if (connectionTooltipTimeoutRef.current) {
        clearTimeout(connectionTooltipTimeoutRef.current);
        connectionTooltipTimeoutRef.current = null;
      }
      
      // Remove any preview nodes
      const existingPreview = document.querySelector('.node-preview');
      if (existingPreview) {
        existingPreview.remove();
      }
    };
  }, [connectionStartHandle, nodes, connectionMode, showConnectionTooltip, screenToFlowPosition, isConnecting]);

  // Handle the end of a connection
  const onConnectEnd: OnConnectEnd = useCallback((event) => {
    // Remove connecting class from the ReactFlow container
    const reactFlowEl = document.querySelector('.react-flow');
    if (reactFlowEl) {
      reactFlowEl.classList.remove('connecting');
    }
    
    // Remove any preview nodes
    const existingPreview = document.querySelector('.node-preview');
    if (existingPreview) {
      existingPreview.remove();
    }
    
    // Clear tooltip state
    setShowConnectionTooltip(false);
    if (connectionTooltipTimeoutRef.current) {
      clearTimeout(connectionTooltipTimeoutRef.current);
      connectionTooltipTimeoutRef.current = null;
    }
    
    // If we don't have a connection start handle, or it's not a valid mouse event, return
    if (!connectionStartHandle || !event || (!('clientX' in event) && !('touches' in event))) {
      setConnectionStartHandle(null);
      // Immediately reset connecting flag
      setIsConnecting(false);
      connectionStartPositionRef.current = null;
      return;
    }
    
    // Get the current mouse position
    const { clientX, clientY } = 'touches' in event && event.touches.length > 0
      ? event.touches[0]
      : ('clientX' in event ? event : { clientX: 0, clientY: 0 });
    
    // Get the ReactFlow bounds
    const reactFlowBounds = reactFlowEl?.getBoundingClientRect();
    if (!reactFlowBounds) {
      setConnectionStartHandle(null);
      // Immediately reset connecting flag
      setIsConnecting(false);
      connectionStartPositionRef.current = null;
      return;
    }
    
    // Convert screen coordinates to flow coordinates
    const position = screenToFlowPosition({
      x: clientX,
      y: clientY
    });
    
    // Get the source node
    const sourceNode = getNode(connectionStartHandle.nodeId);
    if (!sourceNode) {
      setConnectionStartHandle(null);
      setIsConnecting(false);
      connectionStartPositionRef.current = null;
      return;
    }
    
    console.log("Current mode:", connectionMode);
    
    // Set the flag to prevent duplicate connections
    isCreatingConnectionRef.current = true;
    
    // NODE MODE: Always create a new node with a connection, regardless of whether we're over an existing node
    if (connectionMode === 'node') {
      console.log("Node mode - creating new node");
      
      // Node dimensions (match the actual dimensions in CustomNode.tsx)
      const nodeWidth = 240;
      const nodeHeight = 150;
      
      // Adjust position to center the node on the cursor
      const newNodePosition = {
        x: position.x - nodeWidth / 2,
        y: position.y - nodeHeight / 2
      };
      
      // Create a new node ID
      const newId = `node-${nodes.length + 1}`;
      
      // Create a new node with empty content at the calculated position
      const newNode: Node = {
        id: newId,
        type: "custom",
        position: newNodePosition,
        data: { 
          content: "",
          isConnecting: false
        },
        selected: true, // Select the new node
      };
      
      // Add the node to the flow, deselecting all other nodes
      setNodes((nds) => [...nds.map(node => ({
        ...node,
        selected: false // Deselect all existing nodes
      })), newNode]);
      
      // After the node is created, create a connection from the source node to the new node
      setTimeout(() => {
        // Re-get the nodes after the update
        const updatedSourceNode = getNode(connectionStartHandle.nodeId);
        const updatedTargetNode = getNode(newId);
        
        if (updatedSourceNode && updatedTargetNode) {
          // Determine smart connection handles
          let sourceHandle, targetHandle;
          
          if (autoConnectMode) {
            const smartHandles = getSmartConnectionHandles(updatedSourceNode, updatedTargetNode);
            sourceHandle = smartHandles.sourceHandle;
            targetHandle = smartHandles.targetHandle;
          } else {
            // Default handles based on connection direction
            if (connectionStartHandle.handleType === 'source') {
              sourceHandle = 'bottom-source';
              targetHandle = 'top-target';
            } else {
              sourceHandle = 'top-source';
              targetHandle = 'bottom-target';
            }
          }
          
          // Create connection parameters
          const params = {
            source: connectionStartHandle.handleType === 'source' ? connectionStartHandle.nodeId : newId,
            sourceHandle: connectionStartHandle.handleType === 'source' ? sourceHandle : targetHandle,
            target: connectionStartHandle.handleType === 'source' ? newId : connectionStartHandle.nodeId,
            targetHandle: connectionStartHandle.handleType === 'source' ? targetHandle : sourceHandle,
          };
          
          // Record this connection to prevent duplicates
          recordRecentConnection(params.source, params.target);
          
          // Create the connection - don't use onConnect to avoid double connections
          const newEdge = {
            ...params,
            id: `edge-${params.source}-${params.target}-${Date.now()}`,
            type: 'buttonedge',
            markerEnd: {
              type: MarkerType.ArrowClosed,
              width: 20,
              height: 20,
              color: '#cccccc',
            },
            style: {
              strokeWidth: 2,
              stroke: '#cccccc',
            },
          };
          
          setEdges((eds) => [...eds, newEdge as Edge]);
          
          // Reset the flag after a short delay
          setTimeout(() => {
            isCreatingConnectionRef.current = false;
          }, 250);
        }
      }, 50);
    }
    // CONNECT MODE: Only try to connect to existing nodes
    else if (connectionMode === 'connect') {
      // Find if we're over an existing node
      let targetNodeAtPosition = null;
      
      // Loop through all nodes to find if mouse is over any of them
      for (const node of nodes) {
        // Skip the source node - we don't want to connect a node to itself
        if (node.id === connectionStartHandle.nodeId) continue;
        
        // Use node dimensions or default values
        const nodeWidth = node.width || 240;
        const nodeHeight = node.height || 150;
        
        // Add a buffer zone around nodes to make them easier to connect to
        const bufferSize = 20;
        
        // Check if position is within node bounds (with buffer)
        const isWithinBounds = (
          position.x >= node.position.x - bufferSize &&
          position.x <= node.position.x + nodeWidth + bufferSize &&
          position.y >= node.position.y - bufferSize &&
          position.y <= node.position.y + nodeHeight + bufferSize
        );
        
        if (isWithinBounds) {
          targetNodeAtPosition = node;
          break; // Found a node, no need to continue checking
        }
      }
      
      // If we found a target node, create a connection
      if (targetNodeAtPosition) {
        console.log("Found target node:", targetNodeAtPosition.id);
        
        // Check if connection already exists or was recently created
        if (isConnectionDuplicate(connectionStartHandle.nodeId, targetNodeAtPosition.id)) {
          console.log("Connection already exists or was recently created - not creating duplicate");
          isCreatingConnectionRef.current = false;
          return;
        }
        
        console.log("Creating connection to existing node:", targetNodeAtPosition.id);
        
        // Determine smart connection handles
        let sourceHandle, targetHandle;
        
        if (autoConnectMode) {
          const smartHandles = getSmartConnectionHandles(sourceNode, targetNodeAtPosition);
          sourceHandle = smartHandles.sourceHandle;
          targetHandle = smartHandles.targetHandle;
        } else {
          // Default handles based on connection direction
          if (connectionStartHandle.handleType === 'source') {
            sourceHandle = 'bottom-source';
            targetHandle = 'top-target';
          } else {
            sourceHandle = 'top-source';
            targetHandle = 'bottom-target';
          }
        }
        
        // Create connection parameters
        const params = {
          source: connectionStartHandle.handleType === 'source' ? connectionStartHandle.nodeId : targetNodeAtPosition.id,
          sourceHandle: connectionStartHandle.handleType === 'source' ? sourceHandle : targetHandle,
          target: connectionStartHandle.handleType === 'source' ? targetNodeAtPosition.id : connectionStartHandle.nodeId,
          targetHandle: connectionStartHandle.handleType === 'source' ? targetHandle : sourceHandle,
        };
        
        // Record this connection to prevent duplicates
        recordRecentConnection(params.source, params.target);
        
        // Create the connection directly instead of using onConnect to avoid double connections
        const newEdge = {
          ...params,
          id: `edge-${params.source}-${params.target}-${Date.now()}`,
          type: 'buttonedge',
          markerEnd: {
            type: MarkerType.ArrowClosed,
            width: 20,
            height: 20,
            color: '#cccccc',
          },
          style: {
            strokeWidth: 2,
            stroke: '#cccccc',
          },
        };
        
        setEdges((eds) => [...eds, newEdge as Edge]);
        
        // Reset the flag after a short delay
        setTimeout(() => {
          isCreatingConnectionRef.current = false;
        }, 250);
      } else {
        console.log("No target node found in connect mode - no action taken");
        isCreatingConnectionRef.current = false;
      }
    } else {
      isCreatingConnectionRef.current = false;
    }
    
    // Clear the connection start handle
    setConnectionStartHandle(null);
    connectionStartPositionRef.current = null;
    
    // Immediately reset the connecting flag instead of using a timeout
    setIsConnecting(false);
  }, [connectionStartHandle, nodes, setNodes, getNode, autoConnectMode, getSmartConnectionHandles, screenToFlowPosition, connectionMode, setEdges, isConnectionDuplicate, recordRecentConnection]);

  // Add a new node at a visible, non-overlapping position near existing nodes
  const onAddNode = useCallback(async () => {
    const newId = `node-${nodes.length + 1}`;
    const { x: viewX, y: viewY, zoom } = getViewport();
    
    // Node dimensions (match the actual dimensions in CustomNode.tsx)
    const nodeWidth = 240;
    const nodeHeight = 150;
    const padding = 20;

    // Calculate position based on whether this is the first node or not
    let position;
    const isFirstNode = nodes.length === 0;

    if (isFirstNode) {
      // For the first node, calculate the exact center of the viewport horizontally
      // but align vertically with the toolbar
      const windowWidth = window.innerWidth;
      
      // Calculate toolbar position - it's fixed at 20px from top plus approximately 50px height
      const toolbarHeight = 44; // Height of toolbar from padding + content
      const toolbarTop = 20; // Top position of toolbar
      const toolbarMiddle = toolbarTop + (toolbarHeight / 2); // Middle of toolbar
      
      // Position node to be centered horizontally and aligned with toolbar vertically
      position = {
        // Center horizontally
        x: (-viewX + windowWidth / 2) / zoom - (nodeWidth / 2 / zoom),
        // Align with toolbar vertically - adding some offset to push it down from toolbar
        y: (-viewY + toolbarMiddle + 80) / zoom - (nodeHeight / 2 / zoom)
      };
    } else {
      // Calculate the center of mass of existing nodes
      const sum = nodes.reduce(
        (acc, node) => ({
          x: acc.x + node.position.x,
          y: acc.y + node.position.y
        }),
        { x: 0, y: 0 }
      );
      const centerX = sum.x / nodes.length;
      const centerY = sum.y / nodes.length;

      // Define a spiral pattern for position searching
      const findPositionInSpiral = () => {
        const spacing = nodeWidth + padding; // Space between positions
        let angle = 0;
        let radius = spacing;
        let bestPosition = null;
        let closestDistance = Infinity;

        // Try positions in a spiral pattern, starting close to the center
        while (radius < Math.max(window.innerWidth, window.innerHeight)) {
          // Calculate position on the spiral
          const x = centerX + radius * Math.cos(angle);
          const y = centerY + radius * Math.sin(angle);

          // Check if this position overlaps with any existing node
          const hasOverlap = nodes.some(node => {
            return (
              x < (node.position.x + nodeWidth + padding) &&
              (x + nodeWidth + padding) > node.position.x &&
              y < (node.position.y + nodeHeight + padding) &&
              (y + nodeHeight + padding) > node.position.y
            );
          });

          if (!hasOverlap) {
            // Calculate distance from center of mass
            const distance = Math.sqrt(
              Math.pow(x - centerX, 2) + Math.pow(y - centerY, 2)
            );

            // Update best position if this is closer than previous best
            if (distance < closestDistance) {
              closestDistance = distance;
              bestPosition = { x, y };
            }

            // If we've found a position that's close enough, use it
            if (distance < spacing * 2) {
              return { x, y };
            }
          }

          // Move to next position on spiral
          angle += Math.PI / 4; // 45-degree increments
          if (angle >= Math.PI * 2) {
            angle = 0;
            radius += spacing;
          }
        }

        // Return the best position found, or center if none found
        return bestPosition || { x: centerX, y: centerY };
      };

      // Find the best position using the spiral pattern
      position = findPositionInSpiral();
    }
    
    // Create a new node with empty content at the calculated position
    const newNode: Node = {
      id: newId,
      type: "custom",
      position,
      data: { content: "" },
      selected: true, // Select the new node
    };
    
    // Add the node to the flow, deselecting all other nodes
    setNodes((nds) => [...nds.map(node => ({
      ...node,
      selected: false // Deselect all existing nodes
    })), newNode]);

    // Center the view on the new node
    setTimeout(() => {
      if (isFirstNode) {
        // For the first node, use higher zoom and ensure perfect centering
        const exactCenter = {
          x: position.x + (nodeWidth / 2 / zoom),
          y: position.y + (nodeHeight / 2 / zoom)
        };
        
        // When setting the center, use a slight vertical offset to account for toolbar
        setCenter(exactCenter.x, exactCenter.y, { 
          zoom: 1.8, // Higher zoom for first node to match screenshot
          duration: 1000  // Longer animation for smoother effect
        });
        
        // Also update the viewport state
        setViewportState({
          x: exactCenter.x,
          y: exactCenter.y,
          zoom: 1.8
        });
      } else {
        // For subsequent nodes, maintain current zoom level
        setCenter(position.x, position.y, { 
          zoom: getViewport().zoom, 
          duration: 500 
        });
      }
    }, 100); // Increased timeout to ensure proper rendering
  }, [nodes, setNodes, setCenter, getViewport, setViewportState]);

  // Save to local storage whenever nodes/edges change
  useEffect(() => {
    if (!isUndoingRef.current) {
      window.localStorage.setItem("flowNodes", JSON.stringify(nodes));
      window.localStorage.setItem("flowEdges", JSON.stringify(edges));
      
      // Process each node to detect content changes and update embeddings
      nodes.forEach(node => {
        const nodeContent = node.data?.content?.trim() || '';
        const nodeId = node.id;
        
        if (nodeContent) {
          const storedEmbedding = nodeEmbeddings[nodeId];
          const prevContent = prevNodeContentsRef.current[nodeId] || '';
          
          // Check if this is a new node with content or if content has changed
          if (!storedEmbedding || (prevContent !== nodeContent)) {
            console.log(`Updating embedding for node ${nodeId} - content changed or new node`);
            
            // Update the stored previous content
            prevNodeContentsRef.current[nodeId] = nodeContent;
            
            // Create or update embedding and suggest connections
            suggestConnections(nodeId);
          }
        }
      });
    }
  }, [nodes, edges, nodeEmbeddings, suggestConnections]);

  // Load from local storage on mount
  useEffect(() => {
    const savedNodes = window.localStorage.getItem("flowNodes");
    const savedEdges = window.localStorage.getItem("flowEdges");

    if (savedNodes && savedEdges) {
      const parsedNodes = JSON.parse(savedNodes);
      const parsedEdges = JSON.parse(savedEdges);
      setNodes(parsedNodes);
      setEdges(parsedEdges);
      // Initialize history with loaded state
      historyRef.current = [{ nodes: parsedNodes, edges: parsedEdges }];
      currentIndexRef.current = 0;
    }
  }, [setNodes, setEdges]);

  // Event handler for clicking on the minimap
  const onMiniMapClick = useCallback((event: React.MouseEvent, position: XYPosition) => {
    setCenter(position.x, position.y, { duration: 800, zoom: 1.5 });
  }, [setCenter]);

  // Handle search
  useEffect(() => {
    const handleSearch = async () => {
      if (!searchQuery.trim()) {
        setSearchResults([]);
        return;
      }
      
      if (!FEATURES.USE_OPENAI_API) {
        // Return mock search results when API is disabled
        setSearchResults([{
          nodeId: nodes[0]?.id || 'mock-node',
          preview: "Mock search result",
          similarity: 0.85
        }]);
        return;
      }
      
      const results = await semanticSearch(
        searchQuery,
        nodes,
        nodeEmbeddings,
        createEmbedding
      );
      
      setSearchResults(results);
      
      // Highlight matching nodes
      setNodes(current => 
        current.map(node => ({
          ...node,
          style: {
            ...node.style,
            boxShadow: results.some(r => r.nodeId === node.id)
              ? '0 0 15px rgba(255, 255, 255, 0.5)'
              : undefined
          }
        }))
      );
    };
    
    const debounce = setTimeout(handleSearch, 300);
    return () => clearTimeout(debounce);
  }, [searchQuery, nodes, nodeEmbeddings, createEmbedding, setNodes]);

  // Update clusters when nodes change
  useEffect(() => {
    const updateClusters = async () => {
      if (!FEATURES.USE_OPENAI_API) {
        // Skip clustering when API is disabled
        setClusters([]);
        return;
      }
      const newClusters = await clusterNodes(nodes, nodeEmbeddings);
      setClusters(newClusters);
    };
    
    updateClusters();
  }, [nodes, nodeEmbeddings]);

  // Extract entities from node content
  useEffect(() => {
    const processEntities = async () => {
      if (!FEATURES.USE_OPENAI_API) {
        // Use mock entities when API is disabled
        const newEntities: {[nodeId: string]: Entity[]} = {};
        nodes.forEach(node => {
          if (node.data?.content?.trim()) {
            newEntities[node.id] = MOCK_DATA.entities;
          }
        });
        setEntities(newEntities);
        return;
      }

      const newEntities: {[nodeId: string]: Entity[]} = {};
      for (const node of nodes) {
        if (node.data?.content?.trim()) {
          const nodeEntities = await extractEntities(node.data.content);
          if (nodeEntities.length > 0) {
            newEntities[node.id] = nodeEntities;
          }
        }
      }
      setEntities(newEntities);
    };
    
    processEntities();
  }, [nodes]);

  // Add keyboard shortcut handler
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Check for Command+K (Mac) or Ctrl+K (Windows)
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault(); // Prevent default browser behavior
        searchInputRef.current?.focus();
      }
      
      // Add shortcut for adding new nodes: Command+N (Mac) or Ctrl+N (Windows)
      // Don't trigger if a node is expanded (user is typing)
      if ((e.metaKey || e.ctrlKey) && e.key === 'n' && 
          !(e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLInputElement) &&
          !expandedNodeId) {
        e.preventDefault(); // Prevent default browser behavior
        onAddNode();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onAddNode, expandedNodeId]);

  // Add back the missing handleKeyDown function
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      searchNotes(searchQuery);
    } else if (e.key === 'Escape') {
      if (searchQuery) {
        // If there's text, clear it
        setSearchQuery('');
        setSearchResults([]);
      } else {
        // If search is empty, blur the input
        searchInputRef.current?.blur();
      }
    }
  };

  // Update the toolbar styles
  const toolbarStyle = {
    position: 'absolute',
    top: '20px',
    left: '50%',
    transform: 'translateX(-50%)',
    display: 'flex',
    alignItems: 'center',
    gap: '12px',
    padding: '12px 16px',
    backgroundColor: 'rgba(17, 17, 17, 0.95)',
    border: '1px solid rgba(255, 255, 255, 0.1)',
    borderRadius: '12px',
    zIndex: 10,
    boxShadow: '0 4px 6px rgba(0, 0, 0, 0.1)',
  } as const;

  const searchInputStyle = {
    width: '250px',
    padding: '8px 12px',
    backgroundColor: 'rgba(30, 30, 30, 0.95)',
    border: '1px solid rgba(255, 255, 255, 0.1)',
    borderRadius: '8px',
    color: '#e5e7eb',
    fontSize: '14px',
    outline: 'none',
  } as const;

  const buttonStyle = {
    padding: '8px 12px',
    backgroundColor: 'rgba(30, 30, 30, 0.95)',
    border: '1px solid rgba(255, 255, 255, 0.1)',
    borderRadius: '8px',
    color: '#e5e7eb',
    fontSize: '14px',
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    gap: '6px',
    transition: 'all 0.2s ease',
    position: 'relative',
    width: '150px', // Set a fixed width to prevent line breaks
  } as const;

  const settingsPanelStyle = {
    position: 'absolute' as const,
    top: '20px',
    right: '20px',
    backgroundColor: 'rgba(17, 17, 17, 0.95)',
    border: '1px solid rgba(255, 255, 255, 0.1)',
    borderRadius: '12px',
    zIndex: 10,
    boxShadow: '0 4px 6px rgba(0, 0, 0, 0.1)',
    overflow: 'hidden',
    display: 'flex',
    flexDirection: 'row-reverse' as const, // Reverse direction to keep button on the right
    alignItems: 'flex-start',
    width: isSettingsPanelVisible ? '300px' : 'auto',
    transition: 'width 0.3s ease',
  };

  const settingsButtonStyle = {
    padding: '8px',
    backgroundColor: 'rgba(30, 30, 30, 0.95)',
    border: '1px solid rgba(255, 255, 255, 0.1)',
    borderRadius: '8px',
    color: '#666',
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    width: '32px',
    height: '32px',
    transition: 'all 0.2s ease',
    flexShrink: 0, // Prevent button from shrinking
    position: 'relative' as const, // Establish positioning context
    zIndex: 2, // Ensure button stays on top
  };

  const settingsContentStyle = {
    padding: '12px 16px',
    display: isSettingsPanelVisible ? 'block' : 'none',
    width: '100%', // Take up available space
    overflow: 'hidden', // Prevent content from overflowing
    maxWidth: isSettingsPanelVisible ? 'calc(300px - 32px)' : '0', // Account for button width
    transition: 'max-width 0.3s ease',
  };

  const sliderContainerStyle = {
    marginBottom: '16px',
  };

  const sliderStyle = {
    width: '100%',
    accentColor: 'rgba(255, 255, 255, 0.7)',
  };

  const sliderLabelStyle = {
    color: '#e5e7eb',
    fontSize: '14px',
    marginBottom: '8px',
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
  };

  // Handle node expansion/collapse
  const handleNodeExpand = useCallback((nodeId: string, expanded: boolean) => {
    // Just track the expanded node state
    setExpandedNodeId(expanded ? nodeId : null);
    
    // When a node is expanded, add a class to the body to manage global styles
    if (expanded) {
      document.body.classList.add('node-expanded');
    } else {
      document.body.classList.remove('node-expanded');
    }
  }, []);

  // Add double click handler for nodes
  const onNodeDoubleClick = useCallback((event: React.MouseEvent, node: Node) => {
    // Prevent default behavior and stop propagation
    event.preventDefault();
    event.stopPropagation();
    // Let the CustomNode component handle the double-click internally
  }, []);

  // Global key handler for toggling connection mode
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      // Don't trigger if a node is expanded (user is typing)
      if (expandedNodeId) return;
      
      // 'Shift+N' key toggles between connect and node modes
      if (event.code === 'KeyN' && event.shiftKey) {
        event.preventDefault();
        setConnectionMode(prev => prev === 'connect' ? 'node' : 'connect');
        setShowConnectionTooltip(false);
        
        if (connectionTooltipTimeoutRef.current) {
          clearTimeout(connectionTooltipTimeoutRef.current);
          connectionTooltipTimeoutRef.current = null;
        }
      }
    };
    
    window.addEventListener('keydown', handleKeyDown);
    
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [setConnectionMode, setShowConnectionTooltip, connectionTooltipTimeoutRef, expandedNodeId]);

  // Update the ReactFlow container class when connection mode changes
  useEffect(() => {
    const reactFlowEl = document.querySelector('.react-flow');
    if (reactFlowEl) {
      // Remove both classes first
      reactFlowEl.classList.remove('mode-connect');
      reactFlowEl.classList.remove('mode-node');
      
      // Add the appropriate class based on current mode
      reactFlowEl.classList.add(`mode-${connectionMode}`);
    }
  }, [connectionMode]);

  // Add a document click handler to cancel any active connection
  useEffect(() => {
    const handleDocumentClick = (event: MouseEvent) => {
      // If we have an active connection and clicked outside of nodes/handles, cancel it
      if (isConnecting && event.target instanceof Element) {
        // Check if the click was on a node or handle
        const isOnNode = event.target.closest('.react-flow__node');
        const isOnHandle = event.target.closest('.react-flow__handle');
        const isOnEdge = event.target.closest('.react-flow__edge');
        const isOnPane = event.target.closest('.react-flow__pane');
        
        // If clicked on the pane but not on a node or handle, cancel the connection
        if (isOnPane && !isOnNode && !isOnHandle && !isOnEdge) {
          setConnectionStartHandle(null);
          setIsConnecting(false);
          connectionStartPositionRef.current = null;
          
          // Remove connecting class from ReactFlow
          const reactFlowEl = document.querySelector('.react-flow');
          if (reactFlowEl) {
            reactFlowEl.classList.remove('connecting');
          }
        }
      }
    };
    
    document.addEventListener('click', handleDocumentClick);
    
    return () => {
      document.removeEventListener('click', handleDocumentClick);
    };
  }, [isConnecting]);

  // Add a safety effect to ensure connecting state is always consistent with connectionStartHandle
  useEffect(() => {
    // If we don't have a connection start handle, but the connecting flag is true,
    // this means the connecting state got out of sync, so reset it
    if (!connectionStartHandle && isConnecting) {
      console.log("Resetting inconsistent connecting state");
      setIsConnecting(false);
      
      // Also clean up any connection artifacts
      const reactFlowEl = document.querySelector('.react-flow');
      if (reactFlowEl) {
        reactFlowEl.classList.remove('connecting');
      }
      
      const existingPreview = document.querySelector('.node-preview');
      if (existingPreview) {
        existingPreview.remove();
      }
    }
  }, [connectionStartHandle, isConnecting]);

  return (
    <div style={{ width: '100%', height: '100%', background: '#0d0d0d', fontFamily: 'monospace' }}>
      {/* Add this style tag to handle global node expansion styles */}
      <style jsx global>{`
        body.node-expanded {
          overflow: hidden; /* Prevent scrolling when node is expanded */
        }
        
        body.node-expanded .react-flow__pane {
          cursor: default !important;
          pointer-events: none !important;
        }
        
        body.node-expanded .react-flow__handle {
          visibility: hidden;
        }
        
        body.node-expanded .react-flow__node {
          pointer-events: none;
        }
        
        body.node-expanded .react-flow__controls,
        body.node-expanded .react-flow__background,
        body.node-expanded .react-flow__minimap {
          opacity: 0.3;
          transition: opacity 0.3s ease;
        }

        /* Hide handles by default */
        .react-flow__handle {
          opacity: 0;
          visibility: visible;
          transition: opacity 0.3s ease;
          pointer-events: all !important; /* Ensure handles can be clicked even when invisible */
        }

        /* Show handles on node hover */
        .react-flow__node:hover .react-flow__handle {
          opacity: 1;
        }

        /* Always show handles on selected nodes */
        .react-flow__node.selected .react-flow__handle {
          opacity: 1;
        }
        
        /* Always show handles that are being interacted with */
        .react-flow__handle.connecting,
        .react-flow__handle:hover,
        .react-flow__handle.source-handle-connecting,
        .react-flow__handle.target-handle-connecting {
          opacity: 1;
        }

        /* Always show all handles during any connection */
        .react-flow.connecting .react-flow__handle {
          opacity: 1;
        }
        
        /* Mode-specific styles */
        .react-flow.mode-node .react-flow__node {
          pointer-events: all !important; /* Allow node interaction in node mode */
        }
        
        /* In node mode, make existing nodes non-connectable */
        .react-flow.mode-node .react-flow__handle {
          cursor: crosshair !important; /* Show crosshair cursor in node mode */
        }
        
        .react-flow.mode-connect .react-flow__handle {
          cursor: pointer !important; /* Show pointer cursor in connect mode */
        }
        
        /* Customize the connection line */
        .react-flow__edge-path {
          stroke: rgba(255, 255, 255, 0.5);
          stroke-width: 1.5;
          transition: stroke 0.2s, stroke-width 0.2s;
        }
        
        .react-flow__edge:hover .react-flow__edge-path {
          stroke: rgba(255, 255, 255, 0.8);
          stroke-width: 2;
        }
        
        /* Connection mode indicator styles */
        .connection-mode-indicator {
          position: absolute;
          padding: 8px 12px;
          background-color: rgba(0, 0, 0, 0.8);
          border: 1px solid rgba(255, 255, 255, 0.2);
          border-radius: 8px;
          color: white;
          font-size: 14px;
          pointer-events: none;
          z-index: 1000;
          transform: translate(-50%, 20px); /* Changed to position below cursor */
          margin-top: 0;
          box-shadow: 0 2px 8px rgba(0, 0, 0, 0.3);
          transition: opacity 0.2s ease;
        }
        
        .connection-mode-indicator.connect {
          border-left: 3px solid #4caf50;
        }
        
        .connection-mode-indicator.node {
          border-left: 3px solid rgb(139, 5, 166);
        }
        
        .connection-tooltip {
          position: absolute;
          padding: 8px 12px;
          background-color: rgba(0, 0, 0, 0.8);
          border: 1px solid rgba(255, 255, 255, 0.2);
          border-radius: 8px;
          color: white;
          font-size: 14px;
          pointer-events: none;
          z-index: 1000;
          transform: translate(-50%, 20px); /* Changed to position below cursor */
          margin-top: 0;
          box-shadow: 0 2px 8px rgba(0, 0, 0, 0.3);
          max-width: 300px;
          text-align: center;
        }
        
        .key-hint {
          display: inline-block;
          padding: 2px 6px;
          background-color: rgba(255, 255, 255, 0.1);
          border-radius: 4px;
          margin: 0 2px;
          font-family: monospace;
        }
      `}</style>
      
      {/* Connection tooltip */}
      {showConnectionTooltip && connectionTooltipPositionRef.current && (
        <div 
          className="connection-tooltip"
          style={{
            position: 'absolute',
            left: connectionTooltipPositionRef.current.x,
            top: connectionTooltipPositionRef.current.y,
            transform: 'translate(-50%, 20px)', // Move below cursor instead of above
            marginTop: 0,
            zIndex: 1001
          }}
        >
          Press <span className="key-hint">Shift+N</span> to switch to Node Mode
        </div>
      )}
      
      {/* Connection mode indicator - always visible */}
      <div 
        className={`connection-mode-indicator ${connectionMode}`}
        style={{
          position: 'fixed',
          bottom: '30px',
          left: '50%',
          transform: 'translateX(-50%)',
          marginTop: 0,
          zIndex: 1001
        }}
      >
        {connectionMode === 'connect' ? 'Connect Mode: Link existing nodes' : 'Node Mode: Create new nodes'} 
        <span style={{ opacity: 0.7, marginLeft: '8px', fontSize: '12px' }}>
          Press <span className="key-hint">Shift+N</span> to toggle
        </span>
      </div>
      
      <div style={{ 
        position: 'fixed', 
        top: '20px', 
        left: '50%', 
        transform: 'translateX(-50%)', 
        zIndex: 1000
      }}>
        {/* Toolbar */}
        <div style={toolbarStyle}>
          <div style={{ position: 'relative' }}>
            <input
              ref={searchInputRef}
              type="text"
              placeholder="Ask a question..."
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                searchNotes(e.target.value);
              }}
              onKeyDown={handleKeyDown}
              style={searchInputStyle}
            />
            <div style={{
              position: 'absolute',
              right: '8px',
              top: '50%',
              transform: 'translateY(-50%)',
              display: 'flex',
              gap: '4px',
              color: '#666'
            }}>
              <kbd style={{
                padding: '2px 4px',
                fontSize: '12px',
                backgroundColor: 'rgba(0, 0, 0, 0.3)',
                border: '1px solid rgba(255, 255, 255, 0.1)',
                borderRadius: '4px'
              }}>
                {navigator.platform.includes('Mac') ? '⌘' : 'Ctrl'}
              </kbd>
              <kbd style={{
                padding: '2px 4px',
                fontSize: '12px',
                backgroundColor: 'rgba(0, 0, 0, 0.3)',
                border: '1px solid rgba(255, 255, 255, 0.1)',
                borderRadius: '4px'
              }}>
                K
              </kbd>
            </div>
          </div>

          <button
            onClick={onAddNode}
            style={{
              ...buttonStyle,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'flex-start',
              paddingLeft: '12px',
            }}
          >
            Add Node
            <div style={{
              position: 'absolute',
              right: '8px',
              top: '50%',
              transform: 'translateY(-50%)',
              display: 'flex',
              gap: '4px',
              color: '#666'
            }}>
              <kbd style={{
                padding: '2px 4px',
                fontSize: '12px',
                backgroundColor: 'rgba(0, 0, 0, 0.3)',
                border: '1px solid rgba(255, 255, 255, 0.1)',
                borderRadius: '4px'
              }}>
                {navigator.platform.includes('Mac') ? '⌘' : 'Ctrl'}
              </kbd>
              <kbd style={{
                padding: '2px 4px',
                fontSize: '12px',
                backgroundColor: 'rgba(0, 0, 0, 0.3)',
                border: '1px solid rgba(255, 255, 255, 0.1)',
                borderRadius: '4px'
              }}>
                N
              </kbd>
            </div>
          </button>
        </div>
      </div>
      
      {/* Settings Panel */}
      <div style={settingsPanelStyle}>
        <button 
          onClick={() => setIsSettingsPanelVisible(!isSettingsPanelVisible)}
          style={settingsButtonStyle}
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
            <path d="M12 15C13.6569 15 15 13.6569 15 12C15 10.3431 13.6569 9 12 9C10.3431 9 9 10.3431 9 12C9 13.6569 10.3431 15 12 15Z" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
            <path d="M19.4 15C19.2669 15.3016 19.2272 15.6362 19.286 15.9606C19.3448 16.285 19.4995 16.5843 19.73 16.82L19.79 16.88C19.976 17.0657 20.1235 17.2863 20.2241 17.5291C20.3248 17.7719 20.3766 18.0322 20.3766 18.295C20.3766 18.5578 20.3248 18.8181 20.2241 19.0609C20.1235 19.3037 19.976 19.5243 19.79 19.71C19.6043 19.896 19.3837 20.0435 19.1409 20.1441C18.8981 20.2448 18.6378 20.2966 18.375 20.2966C18.1122 20.2966 17.8519 20.2448 17.6091 20.1441C17.3663 20.0435 17.1457 19.896 16.96 19.71L16.9 19.65C16.6643 19.4195 16.365 19.2648 16.0406 19.206C15.7162 19.1472 15.3816 19.1869 15.08 19.32C14.7842 19.4468 14.532 19.6572 14.3543 19.9255C14.1766 20.1938 14.0813 20.5082 14.08 20.83V21C14.08 21.5304 13.8693 22.0391 13.4942 22.4142C13.1191 22.7893 12.6104 23 12.08 23C11.5496 23 11.0409 22.7893 10.6658 22.4142C10.2907 22.0391 10.08 21.5304 10.08 21V20.91C10.0723 20.579 9.96512 20.258 9.77251 19.9887C9.5799 19.7194 9.31074 19.5143 9 19.4C8.69838 19.2669 8.36381 19.2272 8.03941 19.286C7.71502 19.3448 7.41568 19.4995 7.18 19.73L7.12 19.79C6.93425 19.976 6.71368 20.1235 6.47088 20.2241C6.22808 20.3248 5.96783 20.3766 5.705 20.3766C5.44217 20.3766 5.18192 20.3248 4.93912 20.2241C4.69632 20.1235 4.47575 19.976 4.29 19.79C4.10405 19.6043 3.95653 19.3837 3.85588 19.1409C3.75523 18.8981 3.70343 18.6378 3.70343 18.375C3.70343 18.1122 3.75523 17.8519 3.85588 17.6091C3.95653 17.3663 4.10405 17.1457 4.29 16.96L4.35 16.9C4.58054 16.6643 4.73519 16.365 4.794 16.0406C4.85282 15.7162 4.81312 15.3816 4.68 15.08C4.55324 14.7842 4.34276 14.532 4.07447 14.3543C3.80618 14.1766 3.49179 14.0813 3.17 14.08H3C2.46957 14.08 1.96086 13.8693 1.58579 13.4942C1.21071 13.1191 1 12.6104 1 12.08C1 11.5496 1.21071 11.0409 1.58579 10.6658C1.96086 10.2907 2.46957 10.08 3 10.08H3.09C3.42099 10.0723 3.742 9.96512 4.0113 9.77251C4.28059 9.5799 4.48572 9.31074 4.6 9C4.73312 8.69838 4.77282 8.36381 4.714 8.03941C4.65519 7.71502 4.50054 7.41568 4.27 7.18L4.21 7.12C4.02405 6.93425 3.87653 6.71368 3.77588 6.47088C3.67523 6.22808 3.62343 5.96783 3.62343 5.705C3.62343 5.44217 3.67523 5.18192 3.77588 4.93912C3.87653 4.69632 4.02405 4.47575 4.21 4.29C4.39575 4.10405 4.61632 3.95653 4.85912 3.85588C5.10192 3.75523 5.36217 3.70343 5.625 3.70343C5.88783 3.70343 6.14808 3.75523 6.39088 3.85588C6.63368 3.95653 6.85425 4.10405 7.04 4.29L7.1 4.35C7.33568 4.58054 7.63502 4.73519 7.95941 4.794C8.28381 4.85282 8.61838 4.81312 8.92 4.68H9C9.29577 4.55324 9.54802 4.34276 9.72569 4.07447C9.90337 3.80618 9.99872 3.49179 10 3.17V3C10 2.46957 10.2107 1.96086 10.5858 1.58579C10.9609 1.21071 11.4696 1 12 1C12.5304 1 13.0391 1.21071 13.4142 1.58579C13.7893 1.96086 14 2.46957 14 3V3.09C14.0013 3.41179 14.0966 3.72618 14.2743 3.99447C14.452 4.26276 14.7042 4.47324 15 4.6C15.3016 4.73312 15.6362 4.77282 15.9606 4.714C16.285 4.65519 16.5843 4.50054 16.82 4.27L16.88 4.21C17.0657 4.02405 17.2863 3.87653 17.5291 3.77588C17.7719 3.67523 18.0322 3.62343 18.295 3.62343C18.5578 3.62343 18.8181 3.67523 19.0609 3.77588C19.3037 3.87653 19.5243 4.02405 19.71 4.21C19.896 4.39575 20.0435 4.61632 20.1441 4.85912C20.2448 5.10192 20.2966 5.36217 20.2966 5.625C20.2966 5.88783 20.2448 6.14808 20.1441 6.39088C20.0435 6.63368 19.896 6.85425 19.71 7.04L19.65 7.1C19.4195 7.33568 19.2648 7.63502 19.206 7.95941C19.1472 8.28381 19.1869 8.61838 19.32 8.92V9C19.4468 9.29577 19.6572 9.54802 19.9255 9.72569C20.1938 9.90337 20.5082 9.99872 20.83 10H21C21.5304 10 22.0391 10.2107 22.4142 10.5858C22.7893 10.9609 23 11.4696 23 12C23 12.5304 22.7893 13.0391 22.4142 13.4142C22.0391 13.7893 21.5304 14 21 14H20.91C20.5882 14.0013 20.2738 14.0966 20.0055 14.2743C19.7372 14.452 19.5268 14.7042 19.4 15Z" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
          </svg>
        </button>
        
        <div style={settingsContentStyle}>
          <div style={sliderContainerStyle}>
            <div style={sliderLabelStyle}>
              <span>Similarity Threshold</span>
              <span>{(similarityThreshold * 100).toFixed(0)}%</span>
            </div>
            <input
              type="range"
              min="0"
              max="1"
              step="0.05"
              value={similarityThreshold}
              onChange={(e) => setSimilarityThreshold(parseFloat(e.target.value))}
              style={sliderStyle}
            />
          </div>
          
          {/* Auto-connect toggle */}
          <div style={sliderContainerStyle}>
            <div style={sliderLabelStyle}>
              <span>Smart Connection Routing</span>
              <span>{autoConnectMode ? 'On' : 'Off'}</span>
            </div>
            <div style={{
              display: 'flex',
              alignItems: 'center',
              marginTop: '8px'
            }}>
              <input
                type="checkbox"
                id="autoConnectToggle"
                checked={autoConnectMode}
                onChange={(e) => setAutoConnectMode(e.target.checked)}
                style={{
                  accentColor: 'rgba(255, 255, 255, 0.7)',
                  marginRight: '8px',
                  width: '16px',
                  height: '16px'
                }}
              />
              <label htmlFor="autoConnectToggle" style={{ color: '#999', fontSize: '12px' }}>
                Automatically route connections for best visual appearance
              </label>
            </div>
          </div>
        </div>
      </div>
      
      <ReactFlow
        nodes={nodes.map(node => ({
          ...node,
          data: {
            ...node.data,
            entities: entities[node.id] || [],
            onExpand: handleNodeExpand,
            isConnecting: isConnecting, // Pass the connecting flag as state
            onChange: (content: string) => {
              setNodes(nds =>
                nds.map(n => {
                  if (n.id === node.id) {
                    return {
                      ...n,
                      data: {
                        ...n.data,
                        content
                      }
                    };
                  }
                  return n;
                })
              );
            }
          },
          // Make expanded node appear above others
          zIndex: node.id === expandedNodeId ? 1000 : 0,
        }))}
        edges={edges.map(edge => ({
          ...edge,
          style: {
            ...edge.style,
            stroke: edge.selected ? 'rgba(255, 255, 255, 0.8)' : 'rgba(255, 255, 255, 0.2)',
            strokeWidth: edge.selected ? 2 : 1,
          },
        }))}
        onNodesChange={handleNodesChange}
        onEdgesChange={onEdgesChange}
        onConnect={onConnect}
        onConnectStart={onConnectStart}
        onConnectEnd={onConnectEnd}
        onNodeDoubleClick={onNodeDoubleClick}
        nodeTypes={nodeTypes}
        connectionMode={ConnectionMode.Loose}
        connectionRadius={connectionRadius}
        connectionLineComponent={CustomConnectionLine}
        isValidConnection={isValidConnection}
        selectNodesOnDrag={true}
        multiSelectionKeyCode="Shift"
        selectionOnDrag={true}
        panOnDrag={expandedNodeId ? false : [1, 2]}
        selectionMode={SelectionMode.Partial}
        onSelectionStart={customSelection.onSelectionStart}
        onSelectionEnd={customSelection.onSelectionEnd}
        snapToGrid={true}
        snapGrid={[10, 10]}
        minZoom={0.1}
        maxZoom={8}
        defaultViewport={{ x: 0, y: 0, zoom: 1 }}
        fitView
        style={{
          backgroundColor: '#0d0d0d',
        }}
        defaultEdgeOptions={{
          style: { stroke: 'rgba(255, 255, 255, 0.2)', strokeWidth: 1 },
          type: 'smoothstep',
          animated: true,
        }}
      >
        <Controls />
        <Background
          variant={BackgroundVariant.Dots}
          gap={12}
          size={1}
          color="rgba(255, 255, 255, 0.05)"
        />
        <MiniMap
          style={{
            backgroundColor: 'rgba(17, 17, 17, 0.95)',
            border: '1px solid rgba(255, 255, 255, 0.1)',
            borderRadius: '12px',
            boxShadow: '0 4px 6px rgba(0, 0, 0, 0.1)',
            position: 'absolute',
            bottom: '20px',
            right: '20px',
          }}
          nodeColor={(n) => {
            if (n.selected) return 'rgba(255, 255, 255, 0.8)';
            return 'rgba(255, 255, 255, 0.2)';
          }}
          nodeStrokeWidth={3}
          nodeStrokeColor={(n) => {
            if (n.selected) return 'rgba(255, 255, 255, 0.8)';
            return 'rgba(255, 255, 255, 0.2)';
          }}
          onClick={onMiniMapClick}
          zoomable
          pannable
        />
      </ReactFlow>

      {/* Search Results Dropdown */}
      {searchResults.length > 0 && (
        <div style={{
          position: 'fixed',
          top: '80px',
          left: '50%',
          transform: 'translateX(-50%)',
          width: '400px',
          maxHeight: '300px',
          overflowY: 'auto',
          backgroundColor: 'rgba(17, 17, 17, 0.95)',
          border: '1px solid rgba(255, 255, 255, 0.1)',
          borderRadius: '12px',
          boxShadow: '0 4px 6px rgba(0, 0, 0, 0.1)',
          zIndex: 1000,
        }}>
          {searchResults.map((result) => (
            <div
              key={result.nodeId}
              onClick={() => {
                const node = nodes.find(n => n.id === result.nodeId);
                if (node) {
                  setCenter(node.position.x, node.position.y, { duration: 800 });
                }
              }}
              style={{
                padding: '12px 16px',
                borderBottom: '1px solid rgba(255, 255, 255, 0.1)',
                cursor: 'pointer',
                color: '#e5e7eb',
                transition: 'background-color 0.2s ease',
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.backgroundColor = 'rgba(255, 255, 255, 0.05)';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.backgroundColor = 'transparent';
              }}
            >
              <div style={{ marginBottom: '4px' }}>{result.preview}</div>
              <div style={{ color: '#666', fontSize: '12px' }}>
                Similarity: {(result.similarity * 100).toFixed(1)}%
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
} 