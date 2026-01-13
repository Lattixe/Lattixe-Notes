import { useCallback } from 'react';
import { Node, useReactFlow } from 'reactflow';

// Threshold for considering a node as "selected" (percentage of overlap)
const SELECTION_THRESHOLD = 0.5; // 50%

// Debug mode to visualize selection calculation
const DEBUG_SELECTION = false;

/**
 * Custom hook that implements snap selection functionality
 * Selects nodes that are at least 50% covered by the selection area
 */
export default function useCustomSelection() {
  const { getNodes, setNodes } = useReactFlow();

  // Handler for selection end
  const handleSelectionEnd = useCallback((event: React.MouseEvent) => {
    // Access DOM elements to calculate selection area
    const reactFlowNode = document.querySelector('.react-flow');
    if (!reactFlowNode) return;
    
    // Get the selection rectangle element
    const selectionRect = document.querySelector('.react-flow__selection');
    if (!selectionRect) return;
    
    // Clear previous debug elements
    if (DEBUG_SELECTION) {
      document.querySelectorAll('.debug-selection-overlay').forEach(el => el.remove());
    }
    
    // Get all nodes from React Flow
    const allNodes = getNodes();
    
    // Get the current transform values
    const transform = reactFlowNode.getAttribute('style')?.match(/transform: translate\((.*?)px, (.*?)px\) scale\((.*?)\)/);
    if (!transform) return;
    
    const translateX = parseFloat(transform[1]);
    const translateY = parseFloat(transform[2]);
    const scale = parseFloat(transform[3]);
    
    // Get selection rectangle dimensions
    const rect = selectionRect.getBoundingClientRect();
    const reactFlowRect = reactFlowNode.getBoundingClientRect();
    
    // Convert screen coordinates to flow coordinates
    const flowX = (rect.x - reactFlowRect.x - translateX) / scale;
    const flowY = (rect.y - reactFlowRect.y - translateY) / scale;
    const flowWidth = rect.width / scale;
    const flowHeight = rect.height / scale;
    
    // Calculate selection area dimensions
    const selectionArea = {
      left: flowX,
      right: flowX + flowWidth,
      top: flowY,
      bottom: flowY + flowHeight,
      width: flowWidth,
      height: flowHeight
    };
    
    // Store selected node IDs
    const nodeIdsToSelect: string[] = [];
    
    // Process each node 
    allNodes.forEach(node => {
      if (!node.width || !node.height) return;
      
      // Calculate node area
      const nodeArea = {
        left: node.position.x,
        right: node.position.x + node.width,
        top: node.position.y,
        bottom: node.position.y + node.height,
        width: node.width,
        height: node.height
      };
      
      // Calculate intersection area
      const overlapLeft = Math.max(selectionArea.left, nodeArea.left);
      const overlapRight = Math.min(selectionArea.right, nodeArea.right);
      const overlapTop = Math.max(selectionArea.top, nodeArea.top);
      const overlapBottom = Math.min(selectionArea.bottom, nodeArea.bottom);
      
      // Initialize variables for overlap percentage
      let overlapPercentage = 0;
      
      // Check if there is an overlap
      if (overlapLeft < overlapRight && overlapTop < overlapBottom) {
        // Calculate overlap area
        const overlapWidth = overlapRight - overlapLeft;
        const overlapHeight = overlapBottom - overlapTop;
        const overlapArea = overlapWidth * overlapHeight;
        
        // Calculate node area
        const nodeAreaSize = nodeArea.width * nodeArea.height;
        
        // Calculate percentage of overlap
        overlapPercentage = overlapArea / nodeAreaSize;
        
        // Select node if at least the threshold percentage is covered
        if (overlapPercentage >= SELECTION_THRESHOLD) {
          nodeIdsToSelect.push(node.id);
        }
        
        // Add debug visualization if enabled
        if (DEBUG_SELECTION) {
          // Create a debug overlay element
          const debugElement = document.createElement('div');
          debugElement.className = 'debug-selection-overlay';
          
          // Position and style the element to match the node
          debugElement.style.position = 'absolute';
          debugElement.style.left = `${nodeArea.left * scale + translateX + reactFlowRect.x}px`;
          debugElement.style.top = `${nodeArea.top * scale + translateY + reactFlowRect.y}px`;
          debugElement.style.width = `${nodeArea.width * scale}px`;
          debugElement.style.height = `${nodeArea.height * scale}px`;
          debugElement.style.border = '2px solid red';
          debugElement.style.backgroundColor = overlapPercentage >= SELECTION_THRESHOLD ? 
            'rgba(0, 255, 0, 0.3)' : 'rgba(255, 0, 0, 0.3)';
          debugElement.style.zIndex = '9999';
          debugElement.style.pointerEvents = 'none';
          
          // Add percentage text
          debugElement.innerHTML = `<div style="
            background: black; 
            color: white; 
            padding: 2px 4px; 
            font-size: 10px; 
            position: absolute;
            top: 0;
            left: 0;
          ">${Math.round(overlapPercentage * 100)}%</div>`;
          
          // Add to document
          document.body.appendChild(debugElement);
          
          // Clean up after 2 seconds
          setTimeout(() => {
            if (debugElement.parentNode) {
              debugElement.parentNode.removeChild(debugElement);
            }
          }, 2000);
        }
      }
    });
    
    // Update node selections
    if (nodeIdsToSelect.length > 0) {
      setNodes(nodes => 
        nodes.map(node => ({
          ...node,
          selected: nodeIdsToSelect.includes(node.id) || (event.shiftKey && node.selected)
        }))
      );
    }
  }, [getNodes, setNodes]);
  
  // Simple handler for selection start (no action needed)
  const handleSelectionStart = useCallback((event: React.MouseEvent) => {
    // No implementation needed for selection start
  }, []);

  return {
    onSelectionStart: handleSelectionStart,
    onSelectionEnd: handleSelectionEnd
  };
} 