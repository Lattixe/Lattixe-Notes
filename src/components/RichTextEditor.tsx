import React, { useState, useEffect, useCallback } from 'react';
import { useEditor, EditorContent, BubbleMenu, FloatingMenu } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Placeholder from '@tiptap/extension-placeholder';
import Link from '@tiptap/extension-link';
import Image from '@tiptap/extension-image';
import CodeBlock from '@tiptap/extension-code-block';
import { Extension } from '@tiptap/core';

interface RichTextEditorProps {
  content: string;
  onChange: (html: string) => void;
  placeholder?: string;
  autoFocus?: boolean;
  compact?: boolean;
  title?: string;
  onTitleChange?: (title: string) => void;
  titleInputRef?: React.RefObject<HTMLInputElement>;
}

const RichTextEditor: React.FC<RichTextEditorProps> = ({
  content,
  onChange,
  placeholder = 'Type something...',
  autoFocus = false,
  compact = false,
  title = '',
  onTitleChange,
  titleInputRef,
}) => {
  // Create a custom extension to hide h1 tags when title is provided
  const HideH1Extension = Extension.create({
    name: 'hideH1',
    addGlobalAttributes() {
      return [
        {
          types: ['heading'],
          attributes: {
            level: {
              default: 1,
              renderHTML: attributes => {
                // When it's level 1 and we have a title prop, add a class to hide it
                if (attributes.level === 1 && title) {
                  return {
                    class: 'hidden-h1',
                  };
                }
                return {};
              },
            },
          },
        },
      ];
    },
  });

  const editor = useEditor({
    extensions: [
      StarterKit,
      Placeholder.configure({
        placeholder,
      }),
      Link.configure({
        openOnClick: true,
        linkOnPaste: true,
      }),
      Image,
      CodeBlock,
      HideH1Extension,
    ],
    content,
    onUpdate: ({ editor }) => {
      onChange(editor.getHTML());
    },
    autofocus: autoFocus,
  });

  // Reset content when the content prop changes
  useEffect(() => {
    if (editor && content && content !== editor.getHTML()) {
      editor.commands.setContent(content);
    }
  }, [content, editor]);

  // Handle clicks in the editor area to prevent focus issues
  const handleEditorContainerClick = () => {
    if (editor && !editor.isFocused) {
      editor.commands.focus();
    }
  };

  if (!editor) {
    return null;
  }

  return (
    <div className="rich-text-editor" style={{ position: 'relative' }}>
      {!compact && (
        <div className="editor-header" style={{
          padding: '8px 0',
          borderBottom: '1px solid rgba(255, 255, 255, 0.1)',
          marginBottom: '8px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between'
        }}>
          <input
            type="text"
            value={title}
            onChange={(e) => onTitleChange && onTitleChange(e.target.value)}
            placeholder="Header"
            ref={titleInputRef}
            style={{
              fontSize: '18px',
              fontWeight: 500,
              color: '#e5e7eb',
              margin: 0,
              padding: '4px 8px',
              background: 'transparent',
              border: 'none',
              outline: 'none',
              width: '100%',
              fontFamily: 'inherit',
            }}
            tabIndex={1}
            onKeyDown={(e) => {
              // Handle Tab key to move focus to the editor
              if (e.key === 'Tab' && !e.shiftKey) {
                e.preventDefault(); // Prevent default tab behavior
                if (editor) {
                  editor.commands.focus();
                }
              }
            }}
          />
        </div>
      )}

      {editor && (
        <BubbleMenu editor={editor} tippyOptions={{ duration: 100 }}>
          <div style={{
            display: 'flex',
            padding: '4px',
            backgroundColor: 'rgba(17, 17, 17, 0.95)',
            border: '1px solid rgba(255, 255, 255, 0.1)',
            borderRadius: '4px',
            gap: '4px'
          }}>
            <button
              onClick={() => editor.chain().focus().toggleBold().run()}
              className={editor.isActive('bold') ? 'is-active' : ''}
              style={{
                padding: '4px 8px',
                background: editor.isActive('bold') ? 'rgba(255, 255, 255, 0.1)' : 'transparent',
                border: '1px solid rgba(255, 255, 255, 0.1)',
                borderRadius: '4px',
                color: '#e5e7eb',
                cursor: 'pointer',
              }}
            >
              B
            </button>
            <button
              onClick={() => editor.chain().focus().toggleItalic().run()}
              className={editor.isActive('italic') ? 'is-active' : ''}
              style={{
                padding: '4px 8px',
                background: editor.isActive('italic') ? 'rgba(255, 255, 255, 0.1)' : 'transparent',
                border: '1px solid rgba(255, 255, 255, 0.1)',
                borderRadius: '4px',
                color: '#e5e7eb',
                cursor: 'pointer',
                fontStyle: 'italic',
              }}
            >
              I
            </button>
            <button
              onClick={() => editor.chain().focus().toggleCodeBlock().run()}
              className={editor.isActive('codeBlock') ? 'is-active' : ''}
              style={{
                padding: '4px 8px',
                background: editor.isActive('codeBlock') ? 'rgba(255, 255, 255, 0.1)' : 'transparent',
                border: '1px solid rgba(255, 255, 255, 0.1)',
                borderRadius: '4px',
                color: '#e5e7eb',
                cursor: 'pointer',
                fontFamily: 'monospace',
              }}
            >
              {'</>'}
            </button>
            <button
              onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()}
              className={editor.isActive('heading', { level: 1 }) ? 'is-active' : ''}
              style={{
                padding: '4px 8px',
                background: editor.isActive('heading', { level: 1 }) ? 'rgba(255, 255, 255, 0.1)' : 'transparent',
                border: '1px solid rgba(255, 255, 255, 0.1)',
                borderRadius: '4px',
                color: '#e5e7eb',
                cursor: 'pointer',
              }}
            >
              H1
            </button>
            <button
              onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
              className={editor.isActive('heading', { level: 2 }) ? 'is-active' : ''}
              style={{
                padding: '4px 8px',
                background: editor.isActive('heading', { level: 2 }) ? 'rgba(255, 255, 255, 0.1)' : 'transparent',
                border: '1px solid rgba(255, 255, 255, 0.1)',
                borderRadius: '4px',
                color: '#e5e7eb',
                cursor: 'pointer',
              }}
            >
              H2
            </button>
            <button
              onClick={() => editor.chain().focus().toggleBulletList().run()}
              className={editor.isActive('bulletList') ? 'is-active' : ''}
              style={{
                padding: '4px 8px',
                background: editor.isActive('bulletList') ? 'rgba(255, 255, 255, 0.1)' : 'transparent',
                border: '1px solid rgba(255, 255, 255, 0.1)',
                borderRadius: '4px',
                color: '#e5e7eb',
                cursor: 'pointer',
              }}
            >
              • List
            </button>
            <button
              onClick={() => editor.chain().focus().toggleOrderedList().run()}
              className={editor.isActive('orderedList') ? 'is-active' : ''}
              style={{
                padding: '4px 8px',
                background: editor.isActive('orderedList') ? 'rgba(255, 255, 255, 0.1)' : 'transparent',
                border: '1px solid rgba(255, 255, 255, 0.1)',
                borderRadius: '4px',
                color: '#e5e7eb',
                cursor: 'pointer',
              }}
            >
              1. List
            </button>
            <button
              onClick={() => editor.chain().focus().toggleBlockquote().run()}
              className={editor.isActive('blockquote') ? 'is-active' : ''}
              style={{
                padding: '4px 8px',
                background: editor.isActive('blockquote') ? 'rgba(255, 255, 255, 0.1)' : 'transparent',
                border: '1px solid rgba(255, 255, 255, 0.1)',
                borderRadius: '4px',
                color: '#e5e7eb',
                cursor: 'pointer',
              }}
            >
              Quote
            </button>
          </div>
        </BubbleMenu>
      )}

      <div 
        style={{ 
          height: compact ? '100%' : 'auto',
          maxHeight: compact ? '118px' : 'none', // Account for padding in node
          overflow: compact ? 'hidden' : 'visible'
        }}
        onClick={handleEditorContainerClick}
      >
        <EditorContent editor={editor} style={{
          height: '100%',
        }} />
      </div>
      
      <style jsx global>{`
        .ProseMirror {
          height: 100%;
          outline: none;
          color: #e5e7eb;
          font-size: ${compact ? '14px' : '16px'};
          line-height: 1.5;
        }
        .ProseMirror:focus {
          outline: none;
        }
        .ProseMirror p.is-editor-empty:first-child::before {
          content: attr(data-placeholder);
          float: left;
          color: #adb5bd;
          pointer-events: none;
          height: 0;
        }
        ${compact ? `
        .ProseMirror {
          overflow: hidden;
          display: -webkit-box;
          -webkit-line-clamp: 6;
          -webkit-box-orient: vertical;
        }
        ` : ''}
        .ProseMirror p {
          margin: 0.5em 0;
        }
        .ProseMirror h1 {
          font-size: 1.5em;
          font-weight: bold;
          margin: 1em 0 0.5em;
        }
        .ProseMirror h1.hidden-h1 {
          display: none;
        }
        .ProseMirror h2 {
          font-size: 1.3em;
          font-weight: bold;
          margin: 1em 0 0.5em;
        }
        .ProseMirror ul, .ProseMirror ol {
          padding-left: 1.5em;
          margin: 0.5em 0;
        }
        .ProseMirror code {
          background-color: rgba(30, 30, 30, 0.95);
          border-radius: 0.25em;
          padding: 0.1em 0.3em;
          font-family: monospace;
        }
        .ProseMirror pre {
          background-color: rgba(30, 30, 30, 0.95);
          border-radius: 0.5em;
          padding: 0.75em 1em;
          margin: 0.5em 0;
          overflow-x: auto;
        }
        .ProseMirror blockquote {
          border-left: 3px solid rgba(255, 255, 255, 0.2);
          padding-left: 1em;
          margin: 0.5em 0;
          color: rgba(255, 255, 255, 0.7);
        }
      `}</style>
    </div>
  );
};

export default RichTextEditor; 