import React, { useState, useEffect, useRef } from 'react';
import { initializeApp } from 'firebase/app';
import { getAuth, signInAnonymously, signInWithCustomToken, onAuthStateChanged } from 'firebase/auth';
import { getFirestore, doc, onSnapshot, setDoc } from 'firebase/firestore';
import { setLogLevel } from 'firebase/firestore';

// Set Firebase debug logging
setLogLevel('debug');

const App = () => {
  const [mode, setMode] = useState('word');
  const [wordContent, setWordContent] = useState('');
  const [userId, setUserId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [fontSize, setFontSize] = useState('16');
  const [fontColor, setFontColor] = useState('#000000');
  const [fontFamily, setFontFamily] = useState('Inter');
  const [theme, setTheme] = useState('light');
  const [margin, setMargin] = useState('normal');

  // States for the hyperlink modal
  const [showLinkModal, setShowLinkModal] = useState(false);
  const [linkUrl, setLinkUrl] = useState('');
  const [linkText, setLinkText] = useState('');
  const [savedSelection, setSavedSelection] = useState(null);

  // States for the Paint app
  const [color, setColor] = useState('#000000');
  const [brushSize, setBrushSize] = useState(5);
  const [isDrawing, setIsDrawing] = useState(false);
  const [isFilled, setIsFilled] = useState(false);
  const canvasRef = useRef(null);
  const ctxRef = useRef(null);
  const [history, setHistory] = useState([]);
  const [historyIndex, setHistoryIndex] = useState(-1);
  const [tool, setTool] = useState('pencil'); // 'pencil', 'eraser', 'line', 'rectangle', 'circle', 'text', 'dropper'
  const containerRef = useRef(null);

  const dbRef = useRef(null);
  const authRef = useRef(null);
  const wordEditorRef = useRef(null);
  const fileInputRef = useRef(null);
  const debounceTimeout = useRef(null);
  const debounceSaveTimeout = useRef(null);
  const startPosRef = useRef({ x: 0, y: 0 });
  const imageDataRef = useRef(null);
  const [textInput, setTextInput] = useState({ x: 0, y: 0, text: '', show: false });

  const appId = typeof __app_id !== 'undefined' ? __app_id : 'default-app-id';
  const firebaseConfig = JSON.parse(typeof __firebase_config !== 'undefined' ? __firebase_config : '{}');
  const docPath = `/artifacts/${appId}/public/data/office-app/shared-document`;
  const DEBOUNCE_DELAY = 1000;
  const PAINT_SAVE_DELAY = 2000;


  // Initialize Firebase and set up auth listener
  useEffect(() => {
    const initFirebase = async () => {
      try {
        const app = initializeApp(firebaseConfig);
        dbRef.current = getFirestore(app);
        authRef.current = getAuth(app);

        const initialToken = typeof __initial_auth_token !== 'undefined' ? __initial_auth_token : null;
        if (initialToken) {
          await signInWithCustomToken(authRef.current, initialToken);
        } else {
          await signInAnonymously(authRef.current);
        }

        const unsubscribeAuth = onAuthStateChanged(authRef.current, (user) => {
          if (user) {
            setUserId(user.uid);
            setLoading(false);
          } else {
            console.log("User is signed out.");
            if (!initialToken) {
              signInAnonymously(authRef.current).catch((error) => console.error("Anonymous sign-in failed:", error));
            }
          }
        });

        return () => unsubscribeAuth();

      } catch (error) {
        console.error("Firebase initialization failed:", error);
        setLoading(false);
      }
    };

    initFirebase();
  }, []);

  // Set up real-time listener for document updates
  useEffect(() => {
    if (dbRef.current && userId) {
      const docRef = doc(dbRef.current, docPath);
      const unsubscribeSnapshot = onSnapshot(docRef, (docSnap) => {
        if (docSnap.exists()) {
          const data = docSnap.data();
          if (data.wordContent) {
            if (wordEditorRef.current && wordEditorRef.current.innerHTML !== data.wordContent) {
              wordEditorRef.current.innerHTML = data.wordContent;
            }
            setWordContent(data.wordContent);
          }
          if (data.paintData) {
            const img = new Image();
            img.onload = () => {
              const canvas = canvasRef.current;
              if (canvas) {
                const ctx = canvas.getContext('2d');
                ctx.clearRect(0, 0, canvas.width, canvas.height);
                ctx.drawImage(img, 0, 0);
              }
            };
            img.src = data.paintData;
          }
        }
      });
      return () => unsubscribeSnapshot();
    }
  }, [userId]);

  // Save content to Firestore with a debounce to reduce writes
  const debounceSave = (data, delay = DEBOUNCE_DELAY) => {
    if (debounceSaveTimeout.current) {
      clearTimeout(debounceSaveTimeout.current);
    }
    debounceSaveTimeout.current = setTimeout(() => {
      saveDocument(data);
    }, delay);
  };

  const saveDocument = async (data) => {
    if (!userId || !dbRef.current) return;
    try {
      const docRef = doc(dbRef.current, docPath);
      await setDoc(docRef, data, { merge: true });
    } catch (e) {
      console.error("Error writing document:", e);
    }
  };

  // Word editor change handler
  const handleWordInput = (e) => {
    const newContent = e.target.innerHTML;
    setWordContent(newContent);
    debounceSave({ wordContent: newContent });
  };

  // Toolbar commands
  const handleCommand = (command, value = null) => {
    document.execCommand(command, false, value);
    if (wordEditorRef.current) {
      handleWordInput({ target: wordEditorRef.current });
    }
  };

  const handleList = (listType) => {
    document.execCommand(listType);
    if (wordEditorRef.current) {
      handleWordInput({ target: wordEditorRef.current });
    }
  };

  const insertTable = () => {
    const tableHtml = `
      <table style="width:100%; border-collapse: collapse; margin: 10px 0;">
        <tbody>
          <tr>
            <td style="border: 1px solid #ccc; padding: 8px;">Header 1</td>
            <td style="border: 1px solid #ccc; padding: 8px;">Header 2</td>
            <td style="border: 1px solid #ccc; padding: 8px;">Header 3</td>
          </tr>
          <tr>
            <td style="border: 1px solid #ccc; padding: 8px;">Row 1, Cell 1</td>
            <td style="border: 1px solid #ccc; padding: 8px;">Row 1, Cell 2</td>
            <td style="border: 1px solid #ccc; padding: 8px;">Row 1, Cell 3</td>
          </tr>
          <tr>
            <td style="border: 1px solid #ccc; padding: 8px;">Row 2, Cell 1</td>
            <td style="border: 1px solid #ccc; padding: 8px;">Row 2, Cell 2</td>
            <td style="border: 1px solid #ccc; padding: 8px;">Row 2, Cell 3</td>
          </tr>
        </tbody>
      </table>
    `;
    handleCommand('insertHTML', tableHtml);
  };

  const handleImageUpload = (event) => {
    const file = event.target.files[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (e) => {
        const dataUrl = e.target.result;
        // Get image dimensions to create a placeholder
        const img = new Image();
        img.onload = () => {
          const width = img.width > 500 ? 500 : img.width;
          const height = img.height > 300 ? 300 : img.height;
          const filename = file.name.substring(0, file.name.lastIndexOf('.'));

          // Due to single-file app constraints and no backend, we insert a placeholder
          // instead of a large Base64 image.
          const placeholderUrl = `https://placehold.co/${width}x${height}/F0F0F0/000000?text=${filename}`;
          const imgHtml = `<img src="${placeholderUrl}" alt="Placeholder for ${file.name}" style="max-width:100%; height:auto; display:block; margin: 10px auto; border-radius: 8px;" />`;

          // Insert image at cursor position
          if (wordEditorRef.current) {
            wordEditorRef.current.focus();
            const selection = window.getSelection();
            if (selection && selection.rangeCount > 0) {
              const range = selection.getRangeAt(0);
              range.deleteContents();
              const div = document.createElement('div');
              div.innerHTML = imgHtml;
              const frag = document.createDocumentFragment();
              let child;
              while ((child = div.firstChild)) {
                frag.appendChild(child);
              }
              range.insertNode(frag);
              range.collapse(false);
            } else {
              handleCommand('insertHTML', imgHtml);
            }
          }
          // Force a re-render to update the content
          handleWordInput({ target: wordEditorRef.current });
        };
        img.src = dataUrl;
      };
      reader.readAsDataURL(file);
    }
  };

  const clearFormatting = () => {
    const selection = window.getSelection();
    if (selection.rangeCount > 0) {
      const range = selection.getRangeAt(0);
      const tempDiv = document.createElement('div');
      tempDiv.appendChild(range.cloneContents());
      tempDiv.innerHTML = tempDiv.innerHTML.replace(/<[^>]*>/g, '');
      range.deleteContents();
      range.insertNode(document.createTextNode(tempDiv.textContent));
    }
  };

  const handleDownload = () => {
    const content = wordEditorRef.current.innerHTML;
    const blob = new Blob([content], { type: 'text/html' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'document.html';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  // Function to handle link click, saving selection and showing modal
  const handleLinkClick = () => {
    const selection = window.getSelection();
    if (selection.rangeCount > 0) {
      setSavedSelection(selection.getRangeAt(0).cloneRange());
    } else {
      setSavedSelection(null);
    }
    setShowLinkModal(true);
  };

  // Function to insert the link using the saved selection
  const handleInsertLink = () => {
    if (savedSelection) {
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(savedSelection);
      // Fallback if linkText is empty
      const displayText = linkText || linkUrl;
      document.execCommand('insertText', false, displayText);
      document.execCommand('createLink', false, linkUrl);

      // Cleanup
      setSavedSelection(null);
      setLinkUrl('');
      setLinkText('');
      setShowLinkModal(false);

      // Force a re-render to update content
      handleWordInput({ target: wordEditorRef.current });
    }
  };


  // Paint download function
  const handlePaintDownload = () => {
      const canvas = canvasRef.current;
      if (canvas) {
          const link = document.createElement('a');
          link.download = 'my-drawing.png';
          link.href = canvas.toDataURL('image/png');
          link.click();
      }
  };

  // New Paint functionality
  useEffect(() => {
    const canvas = canvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext('2d');
      ctxRef.current = ctx;

      // The key fix for the drawing offset and size issue.
      // We set the canvas's internal dimensions to match its CSS size.
      const handleResize = () => {
        const parent = containerRef.current;
        if (!parent) return;

        // Save the current canvas content before resizing
        const tempImage = new Image();
        tempImage.src = canvas.toDataURL();

        tempImage.onload = () => {
          canvas.width = parent.clientWidth - 48; // Account for padding
          canvas.height = parent.clientHeight;
          ctx.drawImage(tempImage, 0, 0, canvas.width, canvas.height);
        };
      };
      window.addEventListener('resize', handleResize);
      handleResize(); // Initial call

      // Initialize canvas with a white background
      ctx.fillStyle = "white";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      saveCanvasState();

      return () => window.removeEventListener('resize', handleResize);
    }
  }, [mode]);

  const saveCanvasState = () => {
    const canvas = canvasRef.current;
    if (canvas) {
      const newHistory = history.slice(0, historyIndex + 1);
      const newHistoryItem = canvas.toDataURL();
      newHistory.push(newHistoryItem);
      setHistory(newHistory);
      setHistoryIndex(newHistory.length - 1);
      debounceSave({ paintData: newHistoryItem }, PAINT_SAVE_DELAY);
    }
  };

  const undo = () => {
    if (historyIndex > 0) {
      const newIndex = historyIndex - 1;
      setHistoryIndex(newIndex);
      const img = new Image();
      img.onload = () => {
        const ctx = ctxRef.current;
        ctx.clearRect(0, 0, canvasRef.current.width, canvasRef.current.height);
        ctx.drawImage(img, 0, 0);
      };
      img.src = history[newIndex];
      debounceSave({ paintData: history[newIndex] }, PAINT_SAVE_DELAY);
    }
  };

  const redo = () => {
    if (historyIndex < history.length - 1) {
      const newIndex = historyIndex + 1;
      setHistoryIndex(newIndex);
      const img = new Image();
      img.onload = () => {
        const ctx = ctxRef.current;
        ctx.clearRect(0, 0, canvasRef.current.width, canvasRef.current.height);
        ctx.drawImage(img, 0, 0);
      };
      img.src = history[newIndex];
      debounceSave({ paintData: history[newIndex] }, PAINT_SAVE_DELAY);
    }
  };

  // Fixed coordinates to account for canvas scaling
  const getCanvasCoords = (e) => {
    const rect = canvasRef.current.getBoundingClientRect();
    const x = (e.clientX - rect.left) * (canvasRef.current.width / rect.width);
    const y = (e.clientY - rect.top) * (canvasRef.current.height / rect.height);
    return { x, y };
  };

  const startDrawing = (e) => {
    e.preventDefault();
    const { x, y } = getCanvasCoords(e);
    if (tool === 'pencil' || tool === 'eraser') {
      ctxRef.current.beginPath();
      ctxRef.current.moveTo(x, y);
      setIsDrawing(true);
      saveCanvasState();
    } else if (['line', 'rectangle', 'circle'].includes(tool)) {
      startPosRef.current = { x, y };
      // Save the current canvas state before starting the drag
      // This is crucial for drawing the "live preview" shape
      imageDataRef.current = ctxRef.current.getImageData(0, 0, canvasRef.current.width, canvasRef.current.height);
      setIsDrawing(true);
    } else if (tool === 'text') {
      setTextInput({ x, y, text: '', show: true });
    } else if (tool === 'dropper') {
      pickColor(Math.floor(x), Math.floor(y));
    }
  };
  
  const stopDrawing = (e) => {
    if (!isDrawing) return;
    setIsDrawing(false);
    
    // Only save state and draw final shape for shape tools
    if (['line', 'rectangle', 'circle'].includes(tool)) {
        if (e) {
            const { x, y } = getCanvasCoords(e);
            ctxRef.current.putImageData(imageDataRef.current, 0, 0);
            drawShape(x, y);
        }
        saveCanvasState();
    }
  };
  
  const handleMouseOut = () => {
    if (isDrawing) {
      setIsDrawing(false);
      // For shape tools, discard the temporary drawing and restore the last saved state
      if (['line', 'rectangle', 'circle'].includes(tool) && imageDataRef.current) {
        ctxRef.current.putImageData(imageDataRef.current, 0, 0);
      }
    }
  };
  
  const drawShape = (x, y) => {
    const ctx = ctxRef.current;
    const startX = startPosRef.current.x;
    const startY = startPosRef.current.y;
    const width = x - startX;
    const height = y - startY;

    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = brushSize;
    ctx.beginPath();
    
    if (tool === 'rectangle') {
      isFilled ? ctx.fillRect(startX, startY, width, height) : ctx.strokeRect(startX, startY, width, height);
    } else if (tool === 'circle') {
      const dx = x - startX;
      const dy = y - startY;
      const radius = Math.sqrt(dx * dx + dy * dy);
      ctx.arc(startX, startY, radius, 0, 2 * Math.PI);
      isFilled ? ctx.fill() : ctx.stroke();
    } else if (tool === 'line') {
      ctx.moveTo(startX, startY);
      ctx.lineTo(x, y);
      ctx.stroke();
    }
  };

  const draw = (e) => {
    if (!isDrawing) return;
    const { x, y } = getCanvasCoords(e);
    const ctx = ctxRef.current;

    if (tool === 'pencil' || tool === 'eraser') {
      ctx.lineTo(x, y);
      ctx.strokeStyle = tool === 'eraser' ? '#ffffff' : color;
      ctx.lineWidth = brushSize;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.stroke();
    } else if (['line', 'rectangle', 'circle'].includes(tool)) {
      // Draw the "live preview" of the shape by first restoring the canvas
      ctx.putImageData(imageDataRef.current, 0, 0);
      drawShape(x, y);
    }
  };

  const addText = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      const ctx = ctxRef.current;
      // Use the brush size as a base for text size
      ctx.font = `${brushSize * 2}px Inter`;
      ctx.fillStyle = color;
      ctx.fillText(textInput.text, textInput.x, textInput.y);
      setTextInput({ ...textInput, show: false });
      saveCanvasState();
    }
  };
  
  const pickColor = (x, y) => {
    const imageData = ctxRef.current.getImageData(x, y, 1, 1).data;
    const hexColor = '#' + ('000000' + rgbToHex(imageData[0], imageData[1], imageData[2])).slice(-6);
    setColor(hexColor);
    setTool('pencil');
  };

  function rgbToHex(r, g, b) {
    if (r > 255 || g > 255 || b > 255)
        throw "Invalid color component";
    return ((r << 16) | (g << 8) | b).toString(16);
  }

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    const ctx = ctxRef.current;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    // FIX: Clear the text input as well when the canvas is cleared
    setTextInput({ ...textInput, show: false, text: '' });
    saveCanvasState();
  };

  const themeClasses = theme === 'dark'
    ? 'bg-gray-800 text-gray-100'
    : 'bg-gray-100 text-gray-800';

  const themeButtonClasses = theme === 'dark'
    ? 'bg-gray-700 text-white'
    : 'bg-white text-gray-800';

  const themeCardClasses = theme === 'dark'
    ? 'bg-gray-700 shadow-lg'
    : 'bg-white shadow-md';

  const marginClasses = {
    'normal': 'p-6',
    'wide': 'p-10',
    'narrow': 'p-2'
  };

  if (loading) {
    return (
      <div className="fixed inset-0 bg-gray-900 bg-opacity-75 flex items-center justify-center text-white text-xl font-semibold z-50">
        Loading...
      </div>
    );
  }

  return (
    <div className={`flex flex-col h-screen font-inter transition-colors duration-300 ${themeClasses}`}>
      {/* Header and Controls */}
      <header className={`p-4 flex flex-col sm:flex-row items-center justify-between transition-colors duration-300 ${themeCardClasses}`}>
        <h1 className="text-3xl font-bold text-indigo-800 mb-2 sm:mb-0">Collaborative Office</h1>
        <div className="flex space-x-2">
          <button
            onClick={() => setMode('word')}
            className={`px-4 py-2 rounded-lg font-semibold transition-colors duration-200 shadow-md ${mode === 'word' ? 'bg-indigo-700 text-white' : 'bg-indigo-500 text-white'}`}
          >
            Word
          </button>
          <button
            onClick={() => setMode('paint')}
            className={`px-4 py-2 rounded-lg font-semibold transition-colors duration-200 shadow-md ${mode === 'paint' ? 'bg-indigo-700 text-white' : 'bg-indigo-500 text-white'}`}
          >
            Paint
          </button>
        </div>
        <div className="flex items-center space-x-2 mt-2 sm:mt-0">
          <button onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')} className={`p-2 rounded-lg transition-colors duration-200 ${themeButtonClasses}`}>
            {theme === 'light' ? (
              <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-6 h-6"><path strokeLinecap="round" strokeLinejoin="round" d="M12 3v2.25m6.364.364l-1.536 1.536M21 12h-2.25m-.364 6.364l-1.536-1.536M12 21v-2.25m-6.364-.364l1.536-1.536M3 12H5.25m-.364-6.364l1.536 1.536M12 18a6 6 0 110-12 6 6 0 010 12z" /></svg>
            ) : (
              <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-6 h-6"><path strokeLinecap="round" strokeLinejoin="round" d="M21.752 15.002A9.718 9.718 0 0118 15.75c-5.385 0-9.75-4.365-9.75-9.75 0-1.33.266-2.597.748-3.752A9.753 9.753 0 003 11.25c0 5.385 4.365 9.75 9.75 9.75 2.597 0 4.962-1.025 6.75-2.673z" /></svg>
            )}
          </button>
        </div>
      </header>

      <main className="flex-grow flex flex-col">
        {mode === 'word' && (
          <div className={`flex flex-col flex-grow ${marginClasses[margin]}`}>
            {/* Toolbar */}
            <div className={`p-2 rounded-lg mb-4 flex flex-col gap-2 items-start transition-colors duration-300 ${themeCardClasses}`}>
              {/* First row of controls */}
              <div className="flex flex-wrap gap-2 items-center">
                <button className="p-2 rounded-md hover:bg-gray-200 transition-colors duration-200" title="Bold" onClick={() => handleCommand('bold')}>
                  <strong>B</strong>
                </button>
                <button className="p-2 rounded-md hover:bg-gray-200 transition-colors duration-200" title="Italic" onClick={() => handleCommand('italic')}>
                  <i>I</i>
                </button>
                <button className="p-2 rounded-md hover:bg-gray-200 transition-colors duration-200" title="Underline" onClick={() => handleCommand('underline')}>
                  <u>U</u>
                </button>
                <button className="p-2 rounded-md hover:bg-gray-200 transition-colors duration-200" title="Clear Formatting" onClick={clearFormatting}>
                  <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-5 h-5"><path strokeLinecap="round" strokeLinejoin="round" d="M12 1.5a.75.75 0 01.75.75V15a.75.75 0 01-1.5 0V2.25A.75.75 0 0112 1.5zm0 18a.75.75 0 01.75-.75h.5A.75.75 0 0113.5 19v.5A.75.75 0 0112.75 20h-.5a.75.75 0 01-.75-.75v-.5zM12 4.5a.75.75 0 01.75-.75h.5A.75.75 0 0113.5 4v.5a.75.75 0 01-1.5 0v-.5z" /><path strokeLinecap="round" strokeLinejoin="round" d="M12 18.5a.75.75 0 01.75-.75h.5a.75.75 0 010 1.5h-.5a.75.75 0 01-.75-.75zm0 2.5a.75.75 0 01.75-.75h.5a.75.75 0 010 1.5h-.5a.75.75 0 01-.75-.75z" /><path fillRule="evenodd" d="M2.25 12a9.75 9.75 0 1119.5 0 9.75 9.75 0 01-19.5 0zM12 3a9 0 100 18 9 9 0 000-18z" clipRule="evenodd" /></svg>
                </button>
                <div className="w-px h-6 bg-gray-300 mx-2"></div>
                <label htmlFor="fontSize" className="font-semibold text-sm">Font Size:</label>
                <select
                  id="fontSize"
                  value={fontSize}
                  onChange={(e) => {
                    setFontSize(e.target.value);
                    handleCommand('fontSize', e.target.value);
                  }}
                  className="rounded-md border border-gray-300 p-1 text-sm focus:outline-none focus:border-blue-500"
                >
                  {[...Array(16).keys()].map(i => i + 12).map(size => (
                    <option key={size} value={size}>{size}</option>
                  ))}
                </select>
                <label htmlFor="fontColor" className="font-semibold text-sm">Color:</label>
                <input
                  id="fontColor"
                  type="color"
                  value={fontColor}
                  onChange={(e) => {
                    setFontColor(e.target.value);
                    handleCommand('foreColor', e.target.value);
                  }}
                  className="w-8 h-8 rounded-full border-none focus:outline-none"
                />
                <div className="w-px h-6 bg-gray-300 mx-2"></div>
                <label htmlFor="fontFamily" className="font-semibold text-sm">Font:</label>
                <select
                  id="fontFamily"
                  value={fontFamily}
                  onChange={(e) => {
                    setFontFamily(e.target.value);
                    handleCommand('fontName', e.target.value);
                  }}
                  className="rounded-md border border-gray-300 p-1 text-sm focus:outline-none focus:border-blue-500"
                >
                  <option value="Inter">Inter</option>
                  <option value="Arial">Arial</option>
                  <option value="Helvetica">Helvetica</option>
                  <option value="Times New Roman">Times New Roman</option>
                  <option value="Courier New">Courier New</option>
                  <option value="Georgia">Georgia</option>
                  <option value="Verdana">Verdana</option>
                </select>
                <div className="w-px h-6 bg-gray-300 mx-2"></div>
                <label htmlFor="margin" className="font-semibold text-sm">Margins:</label>
                <select
                  id="margin"
                  value={margin}
                  onChange={(e) => setMargin(e.target.value)}
                  className="rounded-md border border-gray-300 p-1 text-sm focus:outline-none focus:border-blue-500"
                >
                  <option value="normal">Normal</option>
                  <option value="wide">Wide</option>
                  <option value="narrow">Narrow</option>
                </select>
              </div>
              {/* Second row of controls */}
              <div className="flex flex-wrap gap-2 items-center">
                <div className="w-px h-6 bg-gray-300 mx-2"></div>
                <button className="p-2 rounded-md hover:bg-gray-200 transition-colors duration-200" title="Align Left" onClick={() => handleCommand('justifyLeft')}>
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M2 4.75A.75.75 0 012.75 4h14.5a.75.75 0 010 1.5H2.75A.75.75 0 012 4.75zm0 10.5a.75.75 0 01.75-.75h14.5a.75.75 0 010 1.5H2.75a.75.75 0 01-.75-.75zM2 9.75A.75.75 0 012.75 9h9.5a.75.75 0 010 1.5h-9.5a.75.75 0 01-.75-.75zm0 2.5A.75.75 0 012.75 11h9.5a.75.75 0 010 1.5h-9.5a.75.75 0 01-.75-.75z" clipRule="evenodd" /></svg>
                </button>
                <button className="p-2 rounded-md hover:bg-gray-200 transition-colors duration-200" title="Align Center" onClick={() => handleCommand('justifyCenter')}>
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M4 4.75a.75.75 0 01.75-.75h10.5a.75.75 0 010 1.5H4.75a.75.75 0 01-.75-.75zm0 10.5a.75.75 0 01.75-.75h10.5a.75.75 0 010 1.5H4.75a.75.75 0 01-.75-.75zM6.25 9.75A.75.75 0 017 9h6a.75.75 0 010 1.5H7a.75.75 0 01-.75-.75zm0 2.5a.75.75 0 01.75-.75h6a.75.75 0 010 1.5H7a.75.75 0 01-.75-.75z" clipRule="evenodd" /></svg>
                </button>
                <button className="p-2 rounded-md hover:bg-gray-200 transition-colors duration-200" title="Align Right" onClick={() => handleCommand('justifyRight')}>
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M5.25 4.75a.75.75 0 01.75-.75h12a.75.75 0 010 1.5H6a.75.75 0 01-.75-.75z" clipRule="evenodd" /></svg>
                </button>
                <div className="w-px h-6 bg-gray-300 mx-2"></div>
                <button className="p-2 rounded-md hover:bg-gray-200 transition-colors duration-200" title="Bulleted List" onClick={() => handleList('insertUnorderedList')}>
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M2.5 11.5A.5.5 0 013 11h14.5a.5.5 0 010 1H3a.5.5 0 01-.5-.5zm0-4A.5.5 0 013 7h14.5a.5.5 0 010 1H3a.5.5 0 01-.5-.5zm0-4A.5.5 0 013 3h14.5a.5.5 0 010 1H3a.5.5 0 01-.5-.5z" clipRule="evenodd" /></svg>
                </button>
                <button className="p-2 rounded-md hover:bg-gray-200 transition-colors duration-200" title="Numbered List" onClick={() => handleList('insertOrderedList')}>
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M2.5 11.5A.5.5 0 013 11h14.5a.5.5 0 010 1H3a.5.5 0 01-.5-.5zm0-4A.5.5 0 013 7h14.5a.5.5 0 010 1H3a.5.5 0 01-.5-.5zm0-4A.5.5 0 013 3h14.5a.5.5 0 010 1H3a.5.5 0 01-.5-.5z" clipRule="evenodd" /></svg>
                </button>
                <button className="p-2 rounded-md hover:bg-gray-200 transition-colors duration-200" title="Insert Table" onClick={insertTable}>
                  <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-5 h-5"><path strokeLinecap="round" strokeLinejoin="round" d="M3.75 12h16.5M3.75 18.75h16.5M3.75 5.25h16.5M6.75 6.75v10.5M12 6.75v10.5M17.25 6.75v10.5" /></svg>
                </button>
                <div className="w-px h-6 bg-gray-300 mx-2"></div>
                <button className="p-2 rounded-md hover:bg-gray-200 transition-colors duration-200" title="Download" onClick={handleDownload}>
                  <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-5 h-5"><path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5M16.5 12L12 16.5m0 0L7.5 12m4.5 4.5V3" /></svg>
                </button>
                {/* Image Upload Button */}
                <button className="p-2 rounded-md hover:bg-gray-200 transition-colors duration-200" title="Insert Image" onClick={() => fileInputRef.current.click()}>
                  <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-5 h-5"><path strokeLinecap="round" strokeLinejoin="round" d="M2.25 15.75l5.159-5.159a2.25 2.25 0 013.182 0l5.159 5.159m-1.5-1.5l1.409-1.409a2.25 2.25 0 013.182 0l2.909 2.909m-18 3.75h16.5a1.5 1.5 0 001.5-1.5V6a1.5 1.5 0 00-1.5-1.5H3.75A1.5 1.5 0 002.25 6v12a1.5 1.5 0 001.5 1.5zm12.75-12a.75.75 0 11-1.5 0 .75.75 0 011.5 0z" /></svg>
                </button>
                <input
                  type="file"
                  ref={fileInputRef}
                  className="hidden"
                  onChange={handleImageUpload}
                  accept="image/*"
                />
                {/* New Hyperlink Button */}
                <button className="p-2 rounded-md hover:bg-gray-200 transition-colors duration-200" title="Insert Link" onClick={handleLinkClick}>
                  <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-5 h-5"><path strokeLinecap="round" strokeLinejoin="round" d="M13.19 8.688a4.5 4.5 0 011.242 7.244l-4.242 4.242a4.5 4.5 0 01-6.364-6.364l1.757-1.757m13.186 3.194a4.5 4.5 0 01-1.242-7.244l-4.242-4.242a4.5 4.5 0 01-6.364 6.364l1.757 1.757m-1.597-4.242a.25.25 0 01-.19.46l-4.242 4.242a.75.75 0 001.06 1.06l4.242-4.242a.25.25 0 01-.19.46z" /></svg>
                </button>
              </div>
            </div>

            {/* Word Editor */}
            <div
              ref={wordEditorRef}
              className={`flex-grow border-4 border-dashed border-transparent focus:border-indigo-500 rounded-lg overflow-y-auto outline-none transition-all duration-300 ${themeCardClasses}`}
              contentEditable="true"
              spellCheck="true"
              onInput={handleWordInput}
            />
          </div>
        )}

        {mode === 'paint' && (
          <div className="flex-grow flex flex-col items-center p-4">
            <div className={`p-2 rounded-lg mb-4 flex flex-wrap gap-2 items-center justify-center transition-colors duration-300 ${themeCardClasses}`}>
              <label htmlFor="color" className="font-semibold text-sm">Current Color:</label>
              <input type="color" value={color} onChange={(e) => setColor(e.target.value)} className="w-8 h-8 rounded-full border-none focus:outline-none" />

              <button onClick={() => setTool('pencil')} className={`p-2 rounded-lg font-semibold transition-colors duration-200 shadow-md ${tool === 'pencil' ? 'bg-indigo-700 text-white' : 'bg-indigo-500 text-white'}`}>
                Pencil
              </button>
              <button onClick={() => setTool('eraser')} className={`p-2 rounded-lg font-semibold transition-colors duration-200 shadow-md ${tool === 'eraser' ? 'bg-indigo-700 text-white' : 'bg-indigo-500 text-white'}`}>
                Eraser
              </button>
              <button onClick={() => setTool('text')} className={`p-2 rounded-lg font-semibold transition-colors duration-200 shadow-md ${tool === 'text' ? 'bg-indigo-700 text-white' : 'bg-indigo-500 text-white'}`}>
                Text
              </button>
              <button onClick={() => setTool('rectangle')} className={`p-2 rounded-lg font-semibold transition-colors duration-200 shadow-md ${tool === 'rectangle' ? 'bg-indigo-700 text-white' : 'bg-indigo-500 text-white'}`}>
                Rectangle
              </button>
              <button onClick={() => setTool('circle')} className={`p-2 rounded-lg font-semibold transition-colors duration-200 shadow-md ${tool === 'circle' ? 'bg-indigo-700 text-white' : 'bg-indigo-500 text-white'}`}>
                Circle
              </button>
              <button onClick={() => setTool('line')} className={`p-2 rounded-lg font-semibold transition-colors duration-200 shadow-md ${tool === 'line' ? 'bg-indigo-700 text-white' : 'bg-indigo-500 text-white'}`}>
                Line
              </button>
              <button onClick={() => setTool('dropper')} className={`p-2 rounded-lg font-semibold transition-colors duration-200 shadow-md ${tool === 'dropper' ? 'bg-indigo-700 text-white' : 'bg-indigo-500 text-white'}`}>
                Eye Dropper
              </button>

              <label htmlFor="brushSize" className="font-semibold text-sm">Size:</label>
              <input type="range" min="1" max="50" value={brushSize} onChange={(e) => setBrushSize(e.target.value)} className="w-24" />

              <label className="flex items-center space-x-2 text-sm font-semibold">
                <input
                  type="checkbox"
                  checked={isFilled}
                  onChange={(e) => setIsFilled(e.target.checked)}
                  className="form-checkbox h-5 w-5 rounded-md text-indigo-600 transition duration-150 ease-in-out"
                />
                <span>Fill Shapes</span>
              </label>

              <button
                onClick={undo}
                disabled={historyIndex <= 0}
                className={`p-2 rounded-lg font-semibold transition-colors duration-200 shadow-md ${historyIndex > 0 ? 'bg-indigo-500 text-white' : 'bg-gray-400 text-gray-700 cursor-not-allowed'}`}
              >
                Undo
              </button>
              <button
                onClick={redo}
                disabled={historyIndex >= history.length - 1}
                className={`p-2 rounded-lg font-semibold transition-colors duration-200 shadow-md ${historyIndex < history.length - 1 ? 'bg-indigo-500 text-white' : 'bg-gray-400 text-gray-700 cursor-not-allowed'}`}
              >
                Redo
              </button>
              <button onClick={clearCanvas} className="p-2 rounded-lg font-semibold bg-red-500 text-white hover:bg-red-600 transition-colors duration-200 shadow-md">
                Clear All
              </button>
              <button onClick={handlePaintDownload} className="p-2 rounded-lg font-semibold bg-green-500 text-white hover:bg-green-600 transition-colors duration-200 shadow-md">
                Download
              </button>
            </div>
            {/* Added relative positioning to fix the text input location */}
            <div ref={containerRef} className="flex-grow w-full flex justify-center items-center relative">
              <canvas
                ref={canvasRef}
                className={`flex-grow border-4 rounded-lg bg-white cursor-crosshair ${tool === 'eraser' ? 'border-red-500' : 'border-indigo-500'}`}
                onMouseDown={startDrawing}
                onMouseUp={stopDrawing}
                onMouseOut={handleMouseOut}
                onMouseMove={draw}
              />
              {textInput.show && (
                <textarea
                  className="absolute p-1 bg-white border border-gray-400 rounded-md resize-none"
                  style={{ top: textInput.y, left: textInput.x, transform: 'translate(-50%, -50%)' }}
                  value={textInput.text}
                  onChange={(e) => setTextInput({...textInput, text: e.target.value})}
                  onKeyDown={addText}
                  autoFocus
                />
              )}
            </div>
          </div>
        )}
      </main>

      {/* Hyperlink Modal */}
      {showLinkModal && (
        <div className="fixed inset-0 bg-gray-900 bg-opacity-75 flex items-center justify-center z-50">
          <div className={`p-6 rounded-lg shadow-xl ${themeCardClasses} w-full max-w-sm`}>
            <h3 className="text-xl font-bold mb-4">Insert Hyperlink</h3>
            <div className="flex flex-col space-y-4">
              <input
                type="text"
                value={linkUrl}
                onChange={(e) => setLinkUrl(e.target.value)}
                placeholder="Enter URL (e.g., https://example.com)"
                className={`w-full p-2 rounded-md border ${theme === 'dark' ? 'bg-gray-800 text-white' : 'bg-gray-200'}`}
              />
              <input
                type="text"
                value={linkText}
                onChange={(e) => setLinkText(e.target.value)}
                placeholder="Text to display (optional)"
                className={`w-full p-2 rounded-md border ${theme === 'dark' ? 'bg-gray-800 text-white' : 'bg-gray-200'}`}
              />
              <div className="flex justify-end space-x-2 mt-4">
                <button
                  onClick={() => setShowLinkModal(false)}
                  className="px-4 py-2 rounded-lg font-semibold bg-gray-500 text-white hover:bg-gray-600 transition-colors duration-200"
                >
                  Cancel
                </button>
                <button
                  onClick={handleInsertLink}
                  className="px-4 py-2 rounded-lg font-semibold bg-indigo-700 text-white hover:bg-indigo-800 transition-colors duration-200"
                >
                  Insert Link
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default App;
