"use client";

import React, { useState, useEffect, useRef } from "react";
import { ReactFlowProvider } from "reactflow";
import Flow from "@/components/Flow";
import { createEmbedding, cosineSimilarity } from "@/utils/embedding";

// Create a vector store to hold embeddings for each node
const nodeEmbeddings: { [id: string]: number[] } = {};

// Utility to find similar nodes given an embedding vector
function findSimilarNodes(targetEmbedding: number[], threshold = 0.8): string[] {
  return Object.entries(nodeEmbeddings)
    .filter(([id, embedding]) => {
      const similarity = cosineSimilarity(targetEmbedding, embedding);
      return similarity >= threshold;
    })
    .map(([id]) => id);
}

export default function Page() {
  return (
    <div style={{ 
      width: "100vw", 
      height: "100vh", 
      backgroundColor: "#0d0d0d",
      overflow: "hidden", // Prevent scrollbars
      position: "fixed", // Fix the container
      top: 0,
      left: 0
    }}>
      <ReactFlowProvider>
        <Flow nodeEmbeddings={nodeEmbeddings} findSimilarNodes={findSimilarNodes} createEmbedding={createEmbedding} />
      </ReactFlowProvider>
    </div>
  );
}
