# 🧠 Lattixe Notes

> **AI-Powered Visual Note-Taking Canvas**  
> Transform your thoughts into an intelligent, interconnected knowledge network.

[![Next.js](https://img.shields.io/badge/Next.js-14-black?logo=next.js)](https://nextjs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-blue?logo=typescript)](https://www.typescriptlang.org/)
[![React](https://img.shields.io/badge/React-18-blue?logo=react)](https://reactjs.org/)
[![AI-Powered](https://img.shields.io/badge/AI-OpenAI%20%7C%20Claude-green)](https://openai.com/)
[![License](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

![Lattixe Notes Demo](https://images.unsplash.com/photo-1557804506-669a67965ba0?w=1200&h=600&fit=crop&auto=format)

## ✨ Overview

Lattixe Notes reimagines note-taking by combining the flexibility of a visual canvas with the power of artificial intelligence. Create, connect, and discover insights across your notes like never before.

### 🎯 What Makes Lattixe Special

- **🌐 Visual Canvas**: Infinite canvas for organizing thoughts spatially
- **🤖 AI-Powered**: Semantic search, content clustering, and intelligent suggestions
- **✍️ Multiple Editors**: Rich text, minimal writing mode, and drawing tools
- **🔗 Smart Connections**: AI discovers relationships between your notes
- **🎨 Creative Freedom**: Integrated drawing and diagramming with Excalidraw
- **🔍 Semantic Search**: Find notes by meaning, not just keywords

## 🚀 Features

### 📝 Intelligent Writing

| Feature | Description |
|---------|-------------|
| **Rich Text Editor** | Full-featured TipTap editor with markdown support, code blocks, and formatting |
| **Freewrite Mode** | Distraction-free writing environment inspired by dedicated writing devices |
| **Voice Notes** | Audio recording with AI transcription via Deepgram |
| **Smart Titles** | Auto-generated titles from content, editable Google Docs style |

### 🧠 AI-Powered Intelligence

- **Semantic Search**: Vector-based search finds related content by meaning
- **Content Clustering**: Automatically groups related notes and concepts
- **Entity Extraction**: Identifies people, places, organizations, and concepts
- **Smart Summaries**: AI-generated summaries of note collections
- **Multiple AI Models**: OpenAI GPT-4 and Anthropic Claude 3.5 integration

### 🎨 Visual Organization

- **Node-Based Canvas**: Drag-and-drop interface powered by ReactFlow
- **Smart Connections**: Visual links between related notes
- **Drawing Integration**: Excalidraw for diagrams, sketches, and visual thinking
- **Minimap Navigation**: Bird's eye view of your knowledge landscape
- **Infinite Canvas**: Unlimited space for your ideas

### 🔧 Advanced Tools

- **Undo/Redo System**: Complete history tracking with granular controls
- **Real-time Collaboration** *(Coming Soon)*: Multi-user editing and sharing
- **Export Options** *(Planned)*: PDF, Markdown, and various format support
- **Keyboard Shortcuts**: Efficient navigation and editing workflows

## 🛠️ Technology Stack

### Core Framework
- **[Next.js 14](https://nextjs.org/)** - Full-stack React framework with App Router
- **[TypeScript](https://www.typescriptlang.org/)** - Type-safe development
- **[React 18](https://reactjs.org/)** - Modern React with hooks and suspense
- **[Tailwind CSS](https://tailwindcss.com/)** - Utility-first styling

### AI & Machine Learning
- **[Vercel AI SDK](https://sdk.vercel.ai/)** - AI integration and streaming
- **[OpenAI API](https://openai.com/)** - GPT-4 for chat and embeddings
- **[Anthropic Claude](https://www.anthropic.com/)** - Alternative AI model
- **[Deepgram](https://deepgram.com/)** - Audio transcription
- **[Natural.js](https://github.com/NaturalNode/natural)** - NLP processing

### Visual & Editing
- **[ReactFlow](https://reactflow.dev/)** - Node-based canvas interface
- **[TipTap](https://tiptap.dev/)** - Rich text editor framework
- **[Excalidraw](https://excalidraw.com/)** - Drawing and diagramming
- **[Framer Motion](https://www.framer.com/motion/)** - Smooth animations

### Backend & Storage
- **[Firebase](https://firebase.google.com/)** - Authentication, database, and storage
- **[Vercel](https://vercel.com/)** - Deployment and edge functions

## 🚦 Getting Started

### Prerequisites
- Node.js 18+ and npm
- Firebase project (for authentication)
- OpenAI API key
- Deepgram API key (optional, for audio features)

### Installation

1. **Clone the repository**
   ```bash
   git clone https://github.com/Lattixe/Lattixe-Notes.git
   cd Lattixe-Notes
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Configure environment variables**
   ```bash
   cp .env.example .env.local
   ```
   
   Update `.env.local` with your API keys:
   ```env
   OPENAI_API_KEY=your_openai_api_key_here
   NEXT_PUBLIC_FIREBASE_API_KEY=your_firebase_api_key
   DEEPGRAM_API_KEY=your_deepgram_api_key
   ```

4. **Run the development server**
   ```bash
   npm run dev
   ```

5. **Open your browser**
   Navigate to `http://localhost:3000`

## 📖 Usage Guide

### Creating Your First Note
1. Click "Add Node" or use `⌘N` to create a new note
2. Double-click any node to open the full editor
3. Start typing - the title will auto-generate from your first line
4. Use the toolbar to switch between rich text and freewrite modes

### AI-Powered Features
- **Semantic Search**: Use `⌘K` to search across all notes by meaning
- **Smart Clustering**: AI automatically suggests related notes
- **Entity Recognition**: People, places, and concepts are automatically tagged
- **Voice Notes**: Click the microphone icon to record and transcribe audio

### Canvas Navigation
- **Pan**: Click and drag on empty space
- **Zoom**: Mouse wheel or trackpad gestures
- **Connect Notes**: Drag from one node's edge to another
- **Organize**: Drag nodes to arrange your knowledge visually

## 🔮 Roadmap & Future Features

### 🎯 Near Term (Q2 2024)
- [ ] **Data Persistence**: Robust save/load system for canvas state
- [ ] **Performance Optimization**: Virtual rendering for large canvases
- [ ] **Mobile Support**: Touch-optimized interface for tablets and phones
- [ ] **Testing Suite**: Comprehensive test coverage
- [ ] **Error Boundaries**: Graceful error handling and recovery

### 🚀 Medium Term (Q3-Q4 2024)
- [ ] **Real-time Collaboration**: Multi-user editing with conflict resolution
- [ ] **Advanced Export**: PDF, Markdown, Notion, and other format support
- [ ] **Template System**: Pre-built templates for common use cases
- [ ] **Plugin Architecture**: Extensible system for custom functionality
- [ ] **Advanced AI Features**: 
  - Content recommendations
  - Writing assistance
  - Idea generation
  - Research automation

### 🌟 Long Term Vision (2025+)
- [ ] **Knowledge Graph Visualization**: 3D representation of note relationships
- [ ] **Cross-Platform Sync**: Desktop and mobile app synchronization
- [ ] **Team Workspaces**: Organization-level features and permissions
- [ ] **AI Research Assistant**: Automated research and fact-checking
- [ ] **Integration Ecosystem**: Connect with Notion, Obsidian, Roam, and more
- [ ] **Advanced Analytics**: Insights into your thinking patterns and productivity

## 🤝 Contributing

We welcome contributions from the community! Whether it's:

- 🐛 **Bug Reports**: Help us identify and fix issues
- 💡 **Feature Requests**: Suggest new capabilities
- 📝 **Documentation**: Improve our guides and examples
- 🔧 **Code Contributions**: Submit pull requests with improvements

### Development Guidelines
1. Fork the repository
2. Create a feature branch: `git checkout -b feature/amazing-feature`
3. Commit your changes: `git commit -m 'Add amazing feature'`
4. Push to the branch: `git push origin feature/amazing-feature`
5. Open a Pull Request

## 📄 License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

## 🙏 Acknowledgments

- **[OpenAI](https://openai.com/)** - For powering our AI features
- **[ReactFlow](https://reactflow.dev/)** - For the amazing canvas framework
- **[TipTap](https://tiptap.dev/)** - For the flexible rich text editor
- **[Excalidraw](https://excalidraw.com/)** - For beautiful drawing tools
- **[Vercel](https://vercel.com/)** - For seamless deployment

---

<div align="center">

**Built with ❤️ by the Lattixe Team**

[Website](https://lattixe.com) • [Documentation](https://docs.lattixe.com) • [Discord](https://discord.gg/lattixe) • [Twitter](https://twitter.com/lattixe)

</div>