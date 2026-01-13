import { Node } from 'reactflow';

// Type for node with embedding
export interface NodeWithEmbedding extends Node {
  embedding?: number[];
}

// Test the API connection
export async function testEmbeddingAPI() {
  try {
    const response = await fetch('/api/embeddings');
    const data = await response.json();
    console.log('OpenAI API connection successful!');
    return data.success;
  } catch (error) {
    console.error('Error connecting to OpenAI API:', error);
    return false;
  }
}

// Create embedding for a single text
export async function createEmbedding(text: string): Promise<number[]> {
  try {
    const response = await fetch('/api/embeddings', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ text }),
    });
    
    const data = await response.json();
    if (!response.ok) throw new Error(data.error);
    
    return data.embedding;
  } catch (error) {
    console.error('Error creating embedding:', error);
    return [];
  }
}

// Calculate cosine similarity between two vectors
export function cosineSimilarity(vecA: number[], vecB: number[]): number {
  const dotProduct = vecA.reduce((sum, a, i) => sum + a * vecB[i], 0);
  const magnitudeA = Math.sqrt(vecA.reduce((sum, a) => sum + a * a, 0));
  const magnitudeB = Math.sqrt(vecB.reduce((sum, b) => sum + b * b, 0));
  return dotProduct / (magnitudeA * magnitudeB);
}

// Find similar nodes based on embedding similarity
export function findSimilarNodes(
  targetNode: NodeWithEmbedding,
  allNodes: NodeWithEmbedding[],
  threshold: number = 0.7
): NodeWithEmbedding[] {
  if (!targetNode.embedding) return [];

  return allNodes.filter(node => {
    if (node.id === targetNode.id || !node.embedding) return false;
    
    const similarity = cosineSimilarity(targetNode.embedding!, node.embedding);
    return similarity > threshold;
  });
}

// Create embeddings for multiple nodes
export async function createEmbeddingsForNodes(
  nodes: Node[]
): Promise<NodeWithEmbedding[]> {
  const nodesWithEmbeddings: NodeWithEmbedding[] = [];

  for (const node of nodes) {
    if (node.data?.label) {
      const embedding = await createEmbedding(node.data.label);
      nodesWithEmbeddings.push({
        ...node,
        embedding,
      });
    }
  }

  return nodesWithEmbeddings;
} 