import { Node, Edge } from 'reactflow';
import { cosineSimilarity } from './embedding';

// Types for advanced features
export interface TopicGroup {
  id: string;
  topic: string;
  nodes: string[]; // node IDs
  centroid: number[]; // average embedding
  confidence: number; // how confident we are in this grouping
}

export interface Entity {
  text: string;
  type: 'concept' | 'person' | 'organization' | 'location' | 'date';
  position: [number, number]; // start and end positions in text
}

export interface SearchResult {
  nodeId: string;
  similarity: number;
  preview: string;
}

export interface ConceptMap {
  nodes: Node[];
  edges: Edge[];
  groups: TopicGroup[];
}

// Concept Clustering
export async function clusterNodes(
  nodes: Node[],
  nodeEmbeddings: { [id: string]: number[] },
  minSimilarity: number = 0.7,
  maxClusters: number = 10
): Promise<TopicGroup[]> {
  // Filter nodes that have embeddings
  const validNodes = nodes.filter(node => nodeEmbeddings[node.id]);
  if (validNodes.length === 0) return [];

  // Initialize clusters with the first node
  const clusters: TopicGroup[] = [{
    id: `cluster-0`,
    topic: extractTopic(validNodes[0].data.content),
    nodes: [validNodes[0].id],
    centroid: nodeEmbeddings[validNodes[0].id],
    confidence: 1
  }];

  // Assign remaining nodes to clusters or create new ones
  for (let i = 1; i < validNodes.length; i++) {
    const node = validNodes[i];
    const embedding = nodeEmbeddings[node.id];
    let maxSimilarity = -1;
    let bestCluster = -1;

    // Find the most similar cluster
    clusters.forEach((cluster, index) => {
      const similarity = cosineSimilarity(embedding, cluster.centroid);
      if (similarity > maxSimilarity) {
        maxSimilarity = similarity;
        bestCluster = index;
      }
    });

    // Either add to existing cluster or create new one
    if (maxSimilarity >= minSimilarity) {
      // Add to existing cluster
      clusters[bestCluster].nodes.push(node.id);
      // Update centroid
      clusters[bestCluster].centroid = updateCentroid(
        clusters[bestCluster].nodes,
        nodeEmbeddings
      );
      // Update topic
      clusters[bestCluster].topic = await generateClusterTopic(
        clusters[bestCluster].nodes,
        nodes
      );
    } else if (clusters.length < maxClusters) {
      // Create new cluster
      clusters.push({
        id: `cluster-${clusters.length}`,
        topic: extractTopic(node.data.content),
        nodes: [node.id],
        centroid: embedding,
        confidence: 1
      });
    }
  }

  return clusters;
}

// Semantic Search
export async function semanticSearch(
  query: string,
  nodes: Node[],
  nodeEmbeddings: { [id: string]: number[] },
  createEmbedding: (text: string) => Promise<number[]>,
  maxResults: number = 5
): Promise<SearchResult[]> {
  // Get query embedding
  const queryEmbedding = await createEmbedding(query);
  
  // Calculate similarities with all nodes
  const results = nodes
    .filter(node => nodeEmbeddings[node.id])
    .map(node => ({
      nodeId: node.id,
      similarity: cosineSimilarity(queryEmbedding, nodeEmbeddings[node.id]),
      preview: generatePreview(node.data.content)
    }))
    .sort((a, b) => b.similarity - a.similarity)
    .slice(0, maxResults);

  return results;
}

// Natural Language Processing
export async function extractEntities(text: string): Promise<Entity[]> {
  try {
    const response = await fetch('/api/nlp/entities', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text })
    });
    
    if (!response.ok) {
      throw new Error('Failed to extract entities');
    }
    
    return await response.json();
  } catch (error) {
    console.error('Error extracting entities:', error);
    return [];
  }
}

// Helper functions
function updateCentroid(nodeIds: string[], embeddings: { [id: string]: number[] }): number[] {
  const vectors = nodeIds.map(id => embeddings[id]);
  const dimension = vectors[0].length;
  const centroid = new Array(dimension).fill(0);
  
  vectors.forEach(vector => {
    vector.forEach((value, i) => {
      centroid[i] += value;
    });
  });
  
  return centroid.map(sum => sum / vectors.length);
}

function extractTopic(text: string): string {
  // Simple implementation - use first sentence or first N words
  const firstSentence = text.split(/[.!?]/, 1)[0].trim();
  return firstSentence.length > 30 
    ? firstSentence.substring(0, 30) + '...'
    : firstSentence;
}

async function generateClusterTopic(nodeIds: string[], nodes: Node[]): Promise<string> {
  // Get content from all nodes in cluster
  const contents = nodeIds
    .map(id => nodes.find(n => n.id === id)?.data.content || '')
    .filter(content => content.length > 0)
    .join('\n');

  try {
    const response = await fetch('/api/nlp/summarize', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: contents })
    });
    
    if (!response.ok) {
      return extractTopic(contents); // Fallback to simple extraction
    }
    
    const { summary } = await response.json();
    return summary;
  } catch (error) {
    console.error('Error generating cluster topic:', error);
    return extractTopic(contents); // Fallback to simple extraction
  }
}

function generatePreview(text: string, maxLength: number = 100): string {
  if (text.length <= maxLength) return text;
  return text.substring(0, maxLength - 3) + '...';
} 