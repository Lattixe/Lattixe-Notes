'use client';

import { useCallback, useState } from 'react';
import ReactFlow, {
  MiniMap,
  Controls,
  Background,
  useNodesState,
  useEdgesState,
  addEdge,
  Connection,
  Edge,
  Node,
  BackgroundVariant,
} from 'reactflow';
import 'reactflow/dist/style.css';

const initialNodes: Node[] = [
  {
    id: 'input-1',
    type: 'input',
    data: { label: 'Input Layer' },
    position: { x: 0, y: 50 },
    className: 'bg-indigo-500 text-white rounded-lg border-2 border-indigo-600',
  },
  {
    id: 'hidden-1',
    type: 'default',
    data: { label: 'Hidden Layer 1' },
    position: { x: 200, y: 50 },
    className: 'bg-purple-500 text-white rounded-lg border-2 border-purple-600',
  },
  {
    id: 'output-1',
    type: 'output',
    data: { label: 'Output Layer' },
    position: { x: 400, y: 50 },
    className: 'bg-blue-500 text-white rounded-lg border-2 border-blue-600',
  },
];

const initialEdges: Edge[] = [
  { id: 'e1-2', source: 'input-1', target: 'hidden-1', animated: true },
  { id: 'e2-3', source: 'hidden-1', target: 'output-1', animated: true },
];

export default function NeuralNetFlow() {
  const [nodes, setNodes, onNodesChange] = useNodesState(initialNodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState(initialEdges);

  const onConnect = useCallback(
    (params: Connection | Edge) => setEdges((eds) => addEdge(params, eds)),
    [setEdges]
  );

  return (
    <div className="w-full h-screen bg-gray-900">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onConnect={onConnect}
        className="bg-gray-900"
        defaultViewport={{ x: 0, y: 0, zoom: 1.5 }}
        minZoom={0.2}
        maxZoom={4}
        fitView
      >
        <Controls className="bg-gray-800 bg-opacity-75 border border-gray-700 rounded-lg" />
        <MiniMap
          className="bg-gray-800 bg-opacity-75 border border-gray-700 rounded-lg"
          nodeColor={(n) => {
            switch (n.type) {
              case 'input':
                return '#6366f1';
              case 'output':
                return '#3b82f6';
              default:
                return '#a855f7';
            }
          }}
          maskColor="rgba(17, 24, 39, 0.7)"
        />
        <Background
          variant={BackgroundVariant.Dots}
          gap={12}
          size={1}
          color="#374151"
          className="bg-gray-900"
        />
      </ReactFlow>
    </div>
  );
} 