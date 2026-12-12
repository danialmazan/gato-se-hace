import React from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/fraunces/latin-600.css';
import '@fontsource/source-sans-3/latin-400.css';
import '@fontsource/source-sans-3/latin-500.css';
import '@fontsource/source-sans-3/latin-600.css';
import '@fontsource/source-sans-3/latin-700.css';
import App from './App';
import './style.css';
import './preview-themes.css';

const theme = new URLSearchParams(location.search).get('theme');
if (theme === 'civic' || theme === 'night') document.documentElement.dataset.previewTheme = theme;

createRoot(document.getElementById('root')).render(<App lang={document.documentElement.lang === 'en' ? 'en' : 'es'} />);
