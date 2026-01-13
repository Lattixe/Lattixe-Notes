import React, { useCallback, useState, MouseEvent, useEffect, memo } from "react";
import { Handle, Position, NodeProps, useReactFlow, Edge, Node as ReactFlowNode } from "reactflow";
import { Entity } from "@/utils/advanced-features";
import FreewriteEditor from "./FreewriteEditor";
import ReactDOM from 'react-dom';

// Update NodeProps interface
interface CustomNodeData {
  content: string;
  entities?: Entity[];
  onChange?: (text: string) => void;
  onExpand?: (nodeId: string, expanded: boolean) => void;
  isConnecting?: boolean;
}

interface CustomNodeProps extends NodeProps {
  data: CustomNodeData;
}

// Common handle styles
const handleStyle = {
  background: "#fff",
  width: "8px",
  height: "8px",
  border: "2px solid #2b2b2b",
};

// Delete button styles
const deleteButtonStyle = {
  position: "absolute",
  width: "20px",
  height: "20px",
  padding: 0,
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  backgroundColor: "rgba(75, 85, 99, 0.9)", // gray-600 with opacity
  border: "1px solid rgba(156, 163, 175, 0.3)", // gray-400 border
  borderRadius: "4px",
  color: "#e5e7eb", // gray-200
  cursor: "pointer",
  fontSize: "14px",
  opacity: 0.85,
  transition: "all 0.2s ease",
  zIndex: 10,
} as const;

// Entity tag styles
const entityTagStyle = {
  display: "inline-block",
  padding: "2px 6px",
  margin: "2px",
  borderRadius: "4px",
  fontSize: "12px",
  backgroundColor: "rgba(79, 70, 229, 0.2)",
  color: "#818cf8",
  border: "1px solid rgba(79, 70, 229, 0.3)",
};

// Original handle style with just cursor and z-index improvements
const originalHandleStyle = {
  width: '8px',
  height: '8px',
  backgroundColor: 'rgba(255, 255, 255, 0.2)',
  border: '1px solid rgba(255, 255, 255, 0.1)',
  cursor: 'crosshair',
  zIndex: 50,
};

// Updated handle style to match the screenshot
const newHandleStyle = {
  width: '14px',
  height: '14px',
  backgroundColor: 'rgba(255, 255, 255, 0.25)',
  border: '1px solid rgba(255, 255, 255, 0.3)',
  borderRadius: '50%',
  cursor: 'crosshair',
  zIndex: 50,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  padding: 0,
  boxShadow: '0 1px 2px rgba(0,0,0,0.2)',
} as const;

// Handle plus icon style
const handlePlusStyle = {
  position: 'absolute' as const,
  width: '10px',
  height: '10px',
  color: 'rgba(255, 255, 255, 0.8)',
  fontSize: '14px',
  lineHeight: '10px',
  textAlign: 'center' as const,
  fontWeight: 'bold' as const,
  pointerEvents: 'none' as const,
} as const;

// Collapse button style
const collapseButtonStyle = {
  position: 'absolute' as const,
  top: '12px',
  right: '12px',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  width: '28px',
  height: '28px',
  borderRadius: '6px',
  backgroundColor: 'rgba(30, 30, 30, 0.95)',
  border: '1px solid rgba(255, 255, 255, 0.1)',
  color: '#e5e7eb',
  cursor: 'pointer',
  zIndex: 100,
  transition: 'all 0.2s ease',
};

// Expanded view overlay styles
const overlayStyle = {
  position: 'fixed' as const,
  top: 0,
  left: 0,
  width: '100vw',
  height: '100vh',
  backgroundColor: 'rgba(0, 0, 0, 0.7)',
  zIndex: 1000,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
};

// Expanded node editor container styles
const expandedNodeStyle = {
  padding: '24px',
  borderRadius: '12px',
  width: '80vw',
  maxWidth: '1200px',
  height: '80vh', // Changed from minHeight to fixed height
  backgroundColor: 'rgba(17, 17, 17, 0.95)',
  border: '1px solid rgba(255, 255, 255, 0.1)',
  boxShadow: '0 8px 32px rgba(0, 0, 0, 0.5)',
  fontFamily: 'monospace',
  position: 'relative' as const,
  zIndex: 1001,
};

// ExpandedNodeOverlay component rendered outside the flow
const ExpandedNodeOverlay = ({ 
  content, 
  onChange, 
  onClose,
  nodeId
}: { 
  content: string; 
  onChange: (html: string) => void; 
  onClose: () => void;
  nodeId: string;
}) => {
  // Get the flow instance to access all nodes
  const { getNodes, setNodes, getNode, screenToFlowPosition, setCenter, setViewport } = useReactFlow<CustomNodeData>();
  
  // State for controlling sidebar visibility
  const [showSidebar, setShowSidebar] = useState(true);
  
  // State to track the current node ID being edited
  const [currentNodeId, setCurrentNodeId] = useState(nodeId);
  
  // State for editable title
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [customTitle, setCustomTitle] = useState<string>("");
  
  // Extract a title from the content if possible (now works with plain text)
  const extractTitle = (textContent: string): string => {
    // For plain text, just take the first line as title
    const lines = textContent.split('\n').filter(line => line.trim());
    if (lines.length > 0) {
      const firstLine = lines[0];
      // Take first 30 chars or less
      return firstLine.length > 30 ? `${firstLine.substring(0, 30)}...` : firstLine;
    }
    
    // Return empty string to allow placeholder to show
    return "";
  };

  // Extract title from any node content
  const getNodeTitle = (node: ReactFlowNode<CustomNodeData>) => {
    if (!node.data?.content) return "Untitled";
    
    return extractTitle(node.data.content) || "Untitled";
  };

  // Function to create a new node
  const createNewNode = () => {
    // Save current node before creating new one
    const currentContent = latestContentRef.current;
    
    if (currentNodeId) {
      const currentNode = getNode(currentNodeId);
      if (currentNode && currentNode.data.onChange) {
        currentNode.data.onChange(currentContent);
      }
    }
    
    // Generate a unique ID for the new node
    const newNodeId = `node-${Date.now()}`;
    
    // Get the center of the viewport for positioning
    const centerPosition = screenToFlowPosition({ x: window.innerWidth / 2, y: window.innerHeight / 2 });
    
    // Create the new node
    const newNode = {
      id: newNodeId,
      type: 'custom',
      position: centerPosition,
      data: { 
        content: '',
        onChange: (content: string) => {
          setNodes((nodes) => 
            nodes.map((node) => 
              node.id === newNodeId 
                ? { ...node, data: { ...node.data, content } }
                : node
            )
          );
        }
      },
    };
    
    // Add the new node to the flow
    setNodes((nodes) => [...nodes, newNode]);
    
    // Switch to the new node after a short delay to ensure it's added
    setTimeout(() => {
      // Clear the editor state before switching to ensure clean slate
      setCleanedContent('');
      latestContentRef.current = '';
      
      switchToNode(newNodeId);
    }, 100);
  };
  
  // Function to switch to another node
  const switchToNode = (targetNodeId: string) => {
    // Don't switch if we're already on the target node
    if (currentNodeId === targetNodeId) {
      return;
    }

    // Save current content before switching to update the current node
    const currentContent = latestContentRef.current;
    
    // Always save the current node's content before switching (auto-save)
    if (currentNodeId) {
      const currentNode = getNode(currentNodeId);
      if (currentNode && currentNode.data.onChange) {
        // Save to the current node immediately
        currentNode.data.onChange(currentContent);
      }
    }
    
    // Get the target node and load its content
    const targetNode = getNode(targetNodeId);
    if (targetNode && targetNode.data) {
      // First update the current node ID
      setCurrentNodeId(targetNodeId);
      
      // Visually jump to the target node in the canvas
      if (targetNode.position) {
        setCenter(
          targetNode.position.x + 120, // Center on the node (half of node width)
          targetNode.position.y + 75,  // Center on the node (half of node height)
          { duration: 800, zoom: 1.5 }
        );
      }
      
      // Update node selection - deselect all nodes and select the target
      setNodes((nodes) => 
        nodes.map((node) => ({
          ...node,
          selected: node.id === targetNodeId
        }))
      );
      
      // Then load the target node's content into the editor
      const targetContent = targetNode.data.content || '';
      
      // Update the editor state with the target node's content
      setCleanedContent(targetContent);
      
      // Update the refs immediately to reflect the new content
      latestContentRef.current = targetContent;
      
      // Update title from new node's content
      const lines = targetContent.split('\n').filter(line => line.trim());
      if (lines.length > 0) {
        const firstLine = lines[0].trim();
        const autoTitle = firstLine.length > 50 ? `${firstLine.substring(0, 50)}...` : firstLine;
        setCustomTitle(autoTitle);
      } else {
        setCustomTitle("");
      }
      
      // Force re-render of the editor to ensure clean state
      setTimeout(() => {
        if (targetContent === '') {
          // For completely empty nodes, ensure the editor is truly reset
          setCleanedContent('');
          latestContentRef.current = '';
        }
      }, 50);
    }
  };

  // For plain text, we don't need to remove HTML tags
  const [cleanedContent, setCleanedContent] = useState(content);
  // Use refs to track latest state values for the escape handler
  const latestContentRef = React.useRef(cleanedContent);
  // Add state for fullscreen mode
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Initialize title from content on mount
  useEffect(() => {
    if (!customTitle && cleanedContent) {
      const lines = cleanedContent.split('\n').filter(line => line.trim());
      if (lines.length > 0) {
        const firstLine = lines[0].trim();
        const autoTitle = firstLine.length > 50 ? `${firstLine.substring(0, 50)}...` : firstLine;
        setCustomTitle(autoTitle);
      }
    }
  }, []); // Only run on mount

  // Update refs when state changes
  useEffect(() => {
    latestContentRef.current = cleanedContent;
  }, [cleanedContent]);

  // Create a function to handle any closing action
  const handleClose = () => {
    // Get the latest values from refs
    const currentContent = latestContentRef.current;
    
    // Save content to the current node being edited
    const node = getNode(currentNodeId);
    if (node && node.data.onChange) {
      node.data.onChange(currentContent);
    }
    
    // Ensure the last edited node remains selected and centered
    if (node && node.position) {
      setCenter(
        node.position.x + 120, // Center on the node (half of node width)
        node.position.y + 75,  // Center on the node (half of node height)
        { duration: 800, zoom: 1.5 }
      );
      
      // Update node selection - select only the current node
      setNodes((nodes) => 
        nodes.map((n) => ({
          ...n,
          selected: n.id === currentNodeId
        }))
      );
    }
    
    onClose();
  };

  // Auto-focus is now handled by the FreewriteEditor component
  
  // Separate effect for escape key to avoid re-focusing
  useEffect(() => {
    // Add escape key handler
    const handleEscapeKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        // If in fullscreen mode, exit fullscreen but keep editor open
        if (isFullscreen) {
          event.preventDefault();
          setIsFullscreen(false);
          return;
        }
        
        // Otherwise close the editor completely
        // Get the latest values from refs
        const currentContent = latestContentRef.current;
        
        // Save content to the current node
        const currentNode = getNode(currentNodeId);
        if (currentNode && currentNode.data.onChange) {
          currentNode.data.onChange(currentContent);
        }
        
        // Ensure the node remains selected and centered when closing with Escape
        if (currentNode && currentNode.position) {
          setCenter(
            currentNode.position.x + 120,
            currentNode.position.y + 75,
            { duration: 800, zoom: 1.5 }
          );
          
          setNodes((nodes) => 
            nodes.map((n) => ({
              ...n,
              selected: n.id === currentNodeId
            }))
          );
        }
        
        onClose();
      }
    };

    // Add event listener when component mounts
    document.addEventListener('keydown', handleEscapeKey);

    // Clean up event listener when component unmounts
    return () => {
      document.removeEventListener('keydown', handleEscapeKey);
    };
  }, [onChange, onClose, isFullscreen, currentNodeId, getNode]);


  // Handle content changes
  const handleContentChange = (newContent: string) => {
    setCleanedContent(newContent);
    
    // Auto-update title if not manually set (like Google Docs)
    if (!customTitle) {
      // Get first line for title (max 50 characters)
      const lines = newContent.split('\n').filter(line => line.trim());
      if (lines.length > 0) {
        const firstLine = lines[0].trim();
        // Use up to 50 characters for the title
        const autoTitle = firstLine.length > 50 ? `${firstLine.substring(0, 50)}...` : firstLine;
        setCustomTitle(autoTitle);
      }
    }
    
    // Update the current node being edited
    const currentNode = getNode(currentNodeId);
    if (currentNode && currentNode.data.onChange) {
      currentNode.data.onChange(newContent);
    }
  };

  // Define styles for the fullscreen mode - no overlay needed since node covers full screen
  const fullscreenOverlayStyle = {
    position: 'fixed' as const,
    top: 0,
    left: 0,
    width: '100vw',
    height: '100vh',
    background: 'transparent', // No background needed, node covers everything
    display: 'block',
    zIndex: 9998,
    padding: '0',
  };

  const fullscreenNodeStyle = {
    width: '100vw',  // Full viewport width
    height: '100vh', // Full viewport height
    backgroundColor: 'rgba(13, 13, 13, 1)', // Solid dark background for focus mode
    padding: '0', // No padding in fullscreen
    position: 'fixed' as const,
    top: 0,
    left: 0,
    overflow: 'hidden',
    display: 'flex',
    flexDirection: 'column' as const, // Keep column layout for consistency
    borderRadius: '0', // No rounded corners in fullscreen
    boxShadow: 'none', // No shadow needed in fullscreen
    fontFamily: 'monospace',
    zIndex: 9999, // Ensure it's on top of everything
  };

  // Combined styles based on fullscreen state
  const currentOverlayStyle = isFullscreen ? fullscreenOverlayStyle : overlayStyle;
  const currentNodeStyle = isFullscreen ? fullscreenNodeStyle : {
    ...expandedNodeStyle,
    display: 'flex',
    flexDirection: 'column' as const, // Changed to column for the new layout
  };

  // Updated sidebar styles for a more native look
  const sidebarStyle = {
    width: '250px',
    maxHeight: '300px', // Limit height for better UX
    overflowY: 'auto' as const,
    padding: '12px',
    background: 'rgba(15, 15, 15, 0.3)',
    borderRadius: '4px',
    marginTop: '10px', // Small margin from the header
    marginLeft: 'auto', // Push to right side
  };

  // Node list header styles
  const headerStyle = {
    width: '100%',
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingBottom: '12px',
    borderBottom: '1px solid rgba(255, 255, 255, 0.1)',
    marginBottom: '16px',
  };

  // Node list item styles
  const nodeItemStyle = {
    padding: '8px 12px',
    marginBottom: '6px',
    borderRadius: '4px',
    background: 'rgba(30, 30, 30, 0.5)',
    cursor: 'pointer',
    fontSize: '13px',
    whiteSpace: 'nowrap' as const,
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    transition: 'all 0.2s ease',
    border: '1px solid rgba(255, 255, 255, 0.05)',
  };

  // Active node style
  const activeNodeStyle = {
    ...nodeItemStyle,
    background: 'rgba(79, 70, 229, 0.2)',
    borderLeft: '3px solid rgba(79, 70, 229, 0.8)',
    paddingLeft: '9px', // Compensate for the thicker border
  };

  // Button style
  const buttonStyle = {
    background: 'rgba(0, 0, 0, 0.2)',
    border: 'none',
    borderRadius: '4px',
    color: '#e5e7eb',
    width: '28px',
    height: '28px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'pointer',
    padding: 0,
    marginLeft: '8px',
  };

  // Use portal to render outside the flow DOM
  return ReactDOM.createPortal(
    <div style={currentOverlayStyle} onClick={(e) => {
      if (!isFullscreen && e.target === e.currentTarget) {
        // Save content before closing
        const currentContent = latestContentRef.current;
        
        // Save the current node's content before closing
        const currentNode = getNode(currentNodeId);
        if (currentNode && currentNode.data.onChange) {
          currentNode.data.onChange(currentContent);
        }
        
        // Ensure the node remains selected and centered
        if (currentNode && currentNode.position) {
          setCenter(
            currentNode.position.x + 120,
            currentNode.position.y + 75,
            { duration: 800, zoom: 1.5 }
          );
          
          setNodes((nodes) => 
            nodes.map((n) => ({
              ...n,
              selected: n.id === currentNodeId
            }))
          );
        }
        
        onClose();
      }
    }}>
      <div style={{
        ...currentNodeStyle,
        padding: isFullscreen ? '24px' : currentNodeStyle.padding, // Add padding in fullscreen
      }}>
        {/* Header with buttons and title */}
        <div style={headerStyle}>
          <div style={{
            display: 'flex',
            alignItems: 'center',
            flex: 1,
            marginRight: '12px',
          }}>
            {isEditingTitle ? (
              <input
                type="text"
                value={customTitle}
                onChange={(e) => {
                  const newTitle = e.target.value.substring(0, 100); // Limit to 100 characters
                  setCustomTitle(newTitle);
                }}
                onBlur={() => setIsEditingTitle(false)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    setIsEditingTitle(false);
                  }
                }}
                style={{
                  fontSize: '14px',
                  fontWeight: 'bold',
                  background: 'transparent',
                  border: '1px solid rgba(255, 255, 255, 0.2)',
                  borderRadius: '4px',
                  color: '#e5e7eb',
                  padding: '4px 8px',
                  outline: 'none',
                  width: '100%',
                  maxWidth: '400px',
                }}
                autoFocus
                placeholder="Untitled"
              />
            ) : (
              <div
                onClick={() => setIsEditingTitle(true)}
                style={{
                  fontSize: '14px',
                  fontWeight: 'bold',
                  cursor: 'text',
                  padding: '4px 8px',
                  borderRadius: '4px',
                  transition: 'background 0.2s ease',
                  display: 'flex',
                  alignItems: 'center',
                  ':hover': {
                    background: 'rgba(255, 255, 255, 0.05)',
                  },
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.background = 'rgba(255, 255, 255, 0.05)';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.background = 'transparent';
                }}
                title="Click to edit title"
              >
                {customTitle || 'Untitled'}
              </div>
            )}
          </div>
          
          <div style={{
            display: 'flex',
            alignItems: 'center',
          }}>
            {/* Create new node button */}
            <button 
              style={buttonStyle}
              onClick={(e) => {
                e.stopPropagation();
                createNewNode();
              }}
              title="Create new node"
            >
              {/* Plus icon */}
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                <path d="M12 5v14M5 12h14" 
                  stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
            </button>
            
            {/* Toggle sidebar button */}
            <button 
              style={buttonStyle}
              onClick={(e) => {
                e.stopPropagation();
                setShowSidebar(!showSidebar);
              }}
              title={showSidebar ? "Hide node list" : "Show node list"}
            >
              {/* Menu icon */}
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                <path d="M3 12h18M3 6h18M3 18h18" 
                  stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
            </button>

            {/* Toggle fullscreen button */}
            <button 
              style={buttonStyle}
              onClick={(e) => {
                e.stopPropagation();
                setIsFullscreen(!isFullscreen);
              }}
              title={isFullscreen ? "Exit fullscreen" : "Fullscreen mode"}
            >
              {isFullscreen ? (
                // Shrink icon
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                  <path d="M8 3v3a2 2 0 0 1-2 2H3m18 0h-3a2 2 0 0 1-2-2V3m0 18v-3a2 2 0 0 1 2-2h3M3 16h3a2 2 0 0 1 2 2v3" 
                    stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                </svg>
              ) : (
                // Expand icon
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                  <path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7" 
                    stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                </svg>
              )}
            </button>
            
            {/* Close button */}
            <button 
              style={buttonStyle}
              onClick={(e) => {
                e.stopPropagation();
                // Get the latest values from refs
                const currentContent = latestContentRef.current;
                
                // Save the current node's content before closing
                const currentNode = getNode(currentNodeId);
                if (currentNode && currentNode.data.onChange) {
                  currentNode.data.onChange(currentContent);
                }
                
                // Ensure the node remains selected and centered
                if (currentNode && currentNode.position) {
                  setCenter(
                    currentNode.position.x + 120,
                    currentNode.position.y + 75,
                    { duration: 800, zoom: 1.5 }
                  );
                  
                  setNodes((nodes) => 
                    nodes.map((n) => ({
                      ...n,
                      selected: n.id === currentNodeId
                    }))
                  );
                }
                
                onClose();
              }}
              title="Close editor"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                <path d="M18 6L6 18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                <path d="M6 6L18 18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
            </button>
          </div>
        </div>
        
        {/* Content area with either split view or just editor */}
        <div
          style={{
            display: 'flex',
            flexDirection: showSidebar ? 'row' : 'column',
            flex: 1,
            width: '100%',
            height: 'calc(100% - 48px)', // subtract header height
            position: 'relative',
          }}
        >
          {/* Main content area with editor */}
          <div
            style={{
              flex: 1,
              display: 'flex',
              width: '100%',
              height: '100%',
              position: 'relative',
              paddingRight: showSidebar ? '270px' : '0', // Make room for sidebar
            }}
          >
            <FreewriteEditor
              key={currentNodeId} // Force re-render when switching nodes
              content={cleanedContent}
              onChange={handleContentChange}
              placeholder="Begin writing"
              autoFocus={true}
            />
          </div>

          {/* Node list sidebar - now positioned relative to the content area */}
          {showSidebar && (
            <div style={{
              ...sidebarStyle,
              position: 'absolute',
              top: '0',
              right: '0',
            }}>
              <div>
                {getNodes().map((node: ReactFlowNode<CustomNodeData>) => (
                  <div
                    key={node.id}
                    style={node.id === currentNodeId ? activeNodeStyle : nodeItemStyle}
                    onClick={() => node.id !== currentNodeId && switchToNode(node.id)}
                    title={getNodeTitle(node)}
                  >
                    {getNodeTitle(node)}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};

function CustomNode({ id, data, isConnectable, selected }: CustomNodeProps) {
  const [textContent, setTextContent] = useState(data.content || '');
  const [isExpanded, setIsExpanded] = useState(false);
  const { getNode } = useReactFlow();
  
  // Update text when content changes
  useEffect(() => {
    setTextContent(data.content || '');
  }, [data.content]);

  const handleChange = (newText: string) => {
    setTextContent(newText);
    if (data.onChange) {
      data.onChange(newText); // Pass plain text to parent
    }
  };

  // Handle clicks on the node to expand for editing
  const handleClick = (event: React.MouseEvent) => {
    // Prevent event from bubbling up to ReactFlow
    event.stopPropagation();
    
    // Only expand if not already expanded and not in connecting mode
    if (!isExpanded && !data.isConnecting) {
      expandNode();
    }
  };

  const handleDoubleClick = (event: React.MouseEvent) => {
    // Prevent event from bubbling up to ReactFlow
    event.stopPropagation();
    event.preventDefault();
    
    // Only expand if not in connecting mode
    if (!data.isConnecting) {
      expandNode();
    }
  };

  // Common function for expanding the node
  const expandNode = () => {
    setIsExpanded(true);
    // Notify parent component to handle zooming and centering
    if (data.onExpand) {
      data.onExpand(id, true);
    }
  };

  const handleCollapse = () => {
    setIsExpanded(false);
    if (data.onExpand) {
      data.onExpand(id, false);
    }
  };

  // Simple node version style for non-expanded state
  const regularNodeStyle = {
    padding: '16px',
    borderRadius: '12px',
    width: '240px', // Fixed width instead of min/max width
    height: '150px', // Fixed height for consistent node size
    backgroundColor: 'rgba(17, 17, 17, 0.95)',
    border: '1px solid rgba(255, 255, 255, 0.1)',
    boxShadow: selected ? '0 0 0 2px rgba(255, 255, 255, 0.5)' : '0 4px 6px rgba(0, 0, 0, 0.1)',
    fontFamily: 'monospace',
    overflow: 'hidden', // Hide overflow content
    cursor: 'pointer', // Show pointer cursor to indicate clickable
  };

  // Extract title for display in collapsed view (from plain text)
  const extractTitle = (textContent: string): string => {
    // Take the first line as title
    const lines = textContent.split('\n').filter(line => line.trim());
    if (lines.length > 0) {
      const firstLine = lines[0].trim();
      return firstLine.length > 30 ? firstLine.substring(0, 30) + '...' : firstLine;
    }
    return ""; // No title found
  };

  // Get title and content for display
  const nodeTitle = extractTitle(textContent);
  
  // Create a preview of the content excluding the first line (which is the title)
  const getContentPreview = () => {
    const lines = textContent.split('\n').filter(line => line.trim());
    if (lines.length > 1) {
      // Join all lines except the first one
      return lines.slice(1).join(' ').trim();
    }
    return ''; // No content beyond title
  };

  return (
    <>
      {/* Regular node - always render this to maintain ReactFlow's DOM structure */}
      <div
        style={regularNodeStyle}
        onClick={handleClick}
        onDoubleClick={handleDoubleClick}
      >
        {/* Top handles - both source and target */}
        <Handle
          type="target"
          position={Position.Top}
          id="top-target"
          style={{...newHandleStyle, top: '-7px'}}
          isConnectable={isConnectable}
        >
          <div style={handlePlusStyle}>+</div>
        </Handle>
        <Handle
          type="source"
          position={Position.Top}
          id="top-source"
          style={{...newHandleStyle, top: '-7px'}}
          isConnectable={isConnectable}
        >
          <div style={handlePlusStyle}>+</div>
        </Handle>
        
        {/* Left handles - both source and target */}
        <Handle
          type="target"
          position={Position.Left}
          id="left-target"
          style={{...newHandleStyle, left: '-7px'}}
          isConnectable={isConnectable}
        >
          <div style={handlePlusStyle}>+</div>
        </Handle>
        <Handle
          type="source"
          position={Position.Left}
          id="left-source"
          style={{...newHandleStyle, left: '-7px'}}
          isConnectable={isConnectable}
        >
          <div style={handlePlusStyle}>+</div>
        </Handle>
        
        {/* Right handles - both source and target */}
        <Handle
          type="target"
          position={Position.Right}
          id="right-target"
          style={{...newHandleStyle, right: '-7px'}}
          isConnectable={isConnectable}
        >
          <div style={handlePlusStyle}>+</div>
        </Handle>
        <Handle
          type="source"
          position={Position.Right}
          id="right-source"
          style={{...newHandleStyle, right: '-7px'}}
          isConnectable={isConnectable}
        >
          <div style={handlePlusStyle}>+</div>
        </Handle>
        
        {/* Bottom handles - both source and target */}
        <Handle
          type="target"
          position={Position.Bottom}
          id="bottom-target"
          style={{...newHandleStyle, bottom: '-7px'}}
          isConnectable={isConnectable}
        >
          <div style={handlePlusStyle}>+</div>
        </Handle>
        <Handle
          type="source"
          position={Position.Bottom}
          id="bottom-source"
          style={{...newHandleStyle, bottom: '-7px'}}
          isConnectable={isConnectable}
        >
          <div style={handlePlusStyle}>+</div>
        </Handle>
        
        <div
          style={{
            color: '#e5e7eb',
            fontSize: '14px',
            lineHeight: '1.5',
            whiteSpace: 'pre-wrap',
            wordBreak: 'break-word',
            // Hide content when expanded but keep the node structure
            opacity: isExpanded ? 0 : 1,
            height: '100%',
            overflow: 'hidden', // Ensure text stays within the node
            // For text truncation with ellipsis at the end
            display: 'flex',
            flexDirection: 'column',
          }}
        >
          {!isExpanded && (
            <>
              {/* Title area */}
              {nodeTitle && (
                <div style={{
                  fontWeight: 'bold',
                  fontSize: '16px',
                  marginBottom: '6px',
                  borderBottom: '1px solid rgba(255, 255, 255, 0.1)',
                  paddingBottom: '4px',
                }}>
                  {nodeTitle}
                </div>
              )}
              
              {/* Content preview area - read-only */}
              <div style={{
                display: '-webkit-box',
                WebkitLineClamp: nodeTitle ? '5' : '6', // Show less lines if there's a title
                WebkitBoxOrient: 'vertical',
                overflow: 'hidden',
                fontSize: '13px',
                opacity: 0.9,
              }}>
                {getContentPreview()}
              </div>
              
              {/* Click to edit hint - only show for empty nodes */}
              {(!nodeTitle && !getContentPreview().trim()) && (
                <div style={{
                  position: 'absolute',
                  bottom: '8px',
                  right: '8px',
                  fontSize: '10px',
                  opacity: 0.6,
                  fontStyle: 'italic',
                }}>
                  click to edit
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Render expanded view as a portal outside the ReactFlow DOM structure */}
      {isExpanded && (
        <ExpandedNodeOverlay
          content={textContent}
          onChange={handleChange}
          onClose={handleCollapse}
          nodeId={id}
        />
      )}
    </>
  );
}

export default memo(CustomNode); 