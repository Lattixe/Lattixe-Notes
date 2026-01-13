import React, { useState, useEffect, useRef, useCallback } from 'react';

interface FreewriteEditorProps {
  content: string;
  onChange: (content: string) => void;
  placeholder?: string;
  autoFocus?: boolean;
}

const FreewriteEditor: React.FC<FreewriteEditorProps> = ({
  content,
  onChange,
  placeholder = "Begin writing",
  autoFocus = false,
}) => {
  const [text, setText] = useState(content);
  const [fontSize, setFontSize] = useState(18);
  const [selectedFont, setSelectedFont] = useState('Lato');
  const [isTimerRunning, setIsTimerRunning] = useState(false);
  const [timeRemaining, setTimeRemaining] = useState(900); // 15 minutes
  const [backspaceDisabled, setBackspaceDisabled] = useState(false);
  const [showControls, setShowControls] = useState(true);
  const [hoveredControl, setHoveredControl] = useState<string | null>(null);
  
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const timerIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const controlTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  // Font sizes available
  const fontSizes = [16, 18, 20, 22, 24, 26];
  
  // Available fonts matching Freewrite
  const fonts = {
    'Lato': '"Lato", -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif',
    'Arial': 'Arial, "Helvetica Neue", Helvetica, sans-serif',
    'System': '-apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif',
    'Serif': 'Georgia, "Times New Roman", Times, serif',
    'Mono': 'ui-monospace, SFMono-Regular, "SF Mono", Consolas, "Liberation Mono", Menlo, monospace'
  };

  const currentFontFamily = fonts[selectedFont as keyof typeof fonts] || fonts['Lato'];

  // Handle timer
  useEffect(() => {
    if (isTimerRunning && timeRemaining > 0) {
      timerIntervalRef.current = setInterval(() => {
        setTimeRemaining(prev => {
          if (prev <= 1) {
            setIsTimerRunning(false);
            setShowControls(true);
            return 900; // Reset to 15 minutes
          }
          return prev - 1;
        });
      }, 1000);
    } else {
      if (timerIntervalRef.current) {
        clearInterval(timerIntervalRef.current);
      }
    }

    return () => {
      if (timerIntervalRef.current) {
        clearInterval(timerIntervalRef.current);
      }
    };
  }, [isTimerRunning, timeRemaining]);

  // Format timer display exactly like Freewrite
  const formatTimer = () => {
    if (!isTimerRunning && timeRemaining === 900) {
      return '15:00';
    }
    const minutes = Math.floor(timeRemaining / 60);
    const seconds = timeRemaining % 60;
    return `${minutes}:${seconds.toString().padStart(2, '0')}`;
  };

  // Handle text changes
  const handleTextChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const newText = e.target.value;
    setText(newText);
    onChange(newText);
  };

  // Handle keyboard events
  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    // Block backspace if disabled
    if (backspaceDisabled && (e.key === 'Backspace' || e.key === 'Delete')) {
      e.preventDefault();
      return;
    }
    
    // Auto-hide controls when typing
    if (isTimerRunning) {
      setShowControls(false);
      // Clear any existing timeout
      if (controlTimeoutRef.current) {
        clearTimeout(controlTimeoutRef.current);
      }
      // Set timeout to show controls after 3 seconds of no typing
      controlTimeoutRef.current = setTimeout(() => {
        setShowControls(true);
      }, 3000);
    }
  };

  // Handle mouse movement to show controls
  const handleMouseMove = useCallback(() => {
    if (!showControls && !isTimerRunning) {
      setShowControls(true);
    }
  }, [showControls, isTimerRunning]);

  // Cycle through font sizes
  const cycleFontSize = () => {
    const currentIndex = fontSizes.indexOf(fontSize);
    const nextIndex = (currentIndex + 1) % fontSizes.length;
    setFontSize(fontSizes[nextIndex]);
  };

  // Toggle timer
  const toggleTimer = () => {
    if (!isTimerRunning) {
      setIsTimerRunning(true);
      setShowControls(false);
    } else {
      setIsTimerRunning(false);
      setShowControls(true);
      setTimeRemaining(900); // Reset
    }
  };

  // Auto-focus on mount
  useEffect(() => {
    if (autoFocus && textareaRef.current) {
      // Small delay to ensure DOM is ready
      setTimeout(() => {
        if (textareaRef.current) {
          textareaRef.current.focus();
          // Move cursor to end
          const length = textareaRef.current.value.length;
          textareaRef.current.setSelectionRange(length, length);
        }
      }, 100);
    }
  }, [autoFocus]);

  // Update text when content prop changes
  useEffect(() => {
    setText(content);
  }, [content]);

  // Calculate word count
  const wordCount = text.split(/\s+/).filter(word => word.length > 0).length;

  return (
    <div 
      className="freewrite-editor"
      onMouseMove={handleMouseMove}
      style={{
        position: 'relative',
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        backgroundColor: '#0d0d0d', // Match Freewrite dark background
        overflow: 'hidden',
        fontFamily: currentFontFamily,
      }}
    >
      {/* Main Text Area - Takes up most space */}
      <div style={{
        flex: 1,
        display: 'flex',
        justifyContent: 'center',
        alignItems: 'flex-start',
        padding: '40px 40px 20px', // Reduced padding to give more space
        overflow: 'hidden',
        minHeight: 0, // Important for flex child to shrink properly
      }}>
        <textarea
          ref={textareaRef}
          value={text}
          onChange={handleTextChange}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          style={{
            width: '100%',
            maxWidth: '650px', // Centered content like Freewrite
            height: '100%',
            fontSize: `${fontSize}px`,
            lineHeight: 1.6,
            color: '#e5e7eb', // Light gray text
            backgroundColor: 'transparent',
            border: 'none',
            outline: 'none',
            resize: 'none',
            fontFamily: 'inherit',
            overflowY: 'auto',
            scrollbarWidth: 'thin',
            scrollbarColor: '#4b5563 transparent',
            padding: 0,
            margin: 0,
          }}
          className="freewrite-textarea"
        />
      </div>

      {/* Bottom Controls - Pinned to bottom */}
      <div
        style={{
          flexShrink: 0, // Don't shrink
          height: '68px',
          padding: '16px 32px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          backgroundColor: 'rgba(13, 13, 13, 0.95)', // Match Freewrite background
          borderTop: '1px solid rgba(255, 255, 255, 0.08)',
          opacity: showControls ? 1 : (isTimerRunning ? 0.2 : 1),
          transition: 'opacity 0.3s ease',
          fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif',
        }}
      >
        {/* Left side - Font controls */}
        <div style={{ 
          display: 'flex', 
          gap: '16px', 
          alignItems: 'center',
          fontSize: '13px',
          color: '#9ca3af'
        }}>
          <button
            onClick={cycleFontSize}
            onMouseEnter={() => setHoveredControl('fontSize')}
            onMouseLeave={() => setHoveredControl(null)}
            style={{
              background: 'none',
              border: 'none',
              color: hoveredControl === 'fontSize' ? '#e5e7eb' : '#9ca3af',
              cursor: 'pointer',
              fontSize: '13px',
              padding: '4px 0',
              transition: 'color 0.2s ease',
              fontFamily: 'inherit'
            }}
          >
            {fontSize}px
          </button>

          <span style={{ color: '#6b7280' }}>•</span>

          {Object.keys(fonts).map((fontName) => (
            <React.Fragment key={fontName}>
              <button
                onClick={() => setSelectedFont(fontName)}
                onMouseEnter={() => setHoveredControl(fontName)}
                onMouseLeave={() => setHoveredControl(null)}
                style={{
                  background: 'none',
                  border: 'none',
                  color: selectedFont === fontName ? '#e5e7eb' : 
                         (hoveredControl === fontName ? '#e5e7eb' : '#9ca3af'),
                  cursor: 'pointer',
                  fontSize: '13px',
                  padding: '4px 0',
                  transition: 'color 0.2s ease',
                  fontWeight: selectedFont === fontName ? '600' : 'normal',
                  fontFamily: 'inherit'
                }}
              >
                {fontName}
              </button>
              {fontName !== 'Mono' && <span style={{ color: '#6b7280' }}>•</span>}
            </React.Fragment>
          ))}
        </div>

        {/* Right side - Utility controls */}
        <div style={{ 
          display: 'flex', 
          gap: '16px', 
          alignItems: 'center',
          fontSize: '13px',
          color: '#9ca3af'
        }}>
          {/* Timer */}
          <button
            onClick={toggleTimer}
            onMouseEnter={() => setHoveredControl('timer')}
            onMouseLeave={() => setHoveredControl(null)}
            style={{
              background: 'none',
              border: 'none',
              color: isTimerRunning ? '#10b981' : (hoveredControl === 'timer' ? '#e5e7eb' : '#9ca3af'),
              cursor: 'pointer',
              fontSize: '13px',
              padding: '4px 0',
              transition: 'color 0.2s ease',
              fontFamily: 'ui-monospace, monospace',
              letterSpacing: '0.02em'
            }}
          >
            {formatTimer()}
          </button>

          <span style={{ color: '#6b7280' }}>•</span>

          {/* Backspace Toggle */}
          <button
            onClick={() => setBackspaceDisabled(!backspaceDisabled)}
            onMouseEnter={() => setHoveredControl('backspace')}
            onMouseLeave={() => setHoveredControl(null)}
            style={{
              background: 'none',
              border: 'none',
              color: backspaceDisabled ? '#ef4444' : (hoveredControl === 'backspace' ? '#e5e7eb' : '#9ca3af'),
              cursor: 'pointer',
              fontSize: '13px',
              padding: '4px 0',
              transition: 'color 0.2s ease',
              fontFamily: 'inherit'
            }}
          >
            Backspace {backspaceDisabled ? 'Off' : 'On'}
          </button>

          <span style={{ color: '#6b7280' }}>•</span>

          {/* Word Count */}
          <span
            style={{
              color: '#6b7280',
              fontSize: '13px',
              fontFamily: 'inherit'
            }}
          >
            {wordCount} words
          </span>
        </div>
      </div>

      {/* Custom scrollbar styles */}
      <style>{`
        .freewrite-textarea::-webkit-scrollbar {
          width: 8px;
        }
        
        .freewrite-textarea::-webkit-scrollbar-track {
          background: transparent;
        }
        
        .freewrite-textarea::-webkit-scrollbar-thumb {
          background: rgba(75, 85, 99, 0.6);
          border-radius: 4px;
        }
        
        .freewrite-textarea::-webkit-scrollbar-thumb:hover {
          background: rgba(107, 114, 128, 0.8);
        }
        
        .freewrite-textarea::placeholder {
          color: #6b7280;
          opacity: 0.6;
        }

        .freewrite-textarea:focus::placeholder {
          opacity: 0.4;
        }
      `}</style>
    </div>
  );
};

export default FreewriteEditor;