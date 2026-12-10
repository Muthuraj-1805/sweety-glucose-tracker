import React from 'react';
import { createRoot } from 'react-dom/client';
import { MotionConfig } from 'motion/react';
import App from './App.jsx';
import { initialTheme } from './UI.jsx';
import './premium.css';
import './responsive.css';
document.documentElement.dataset.theme = initialTheme();
createRoot(document.getElementById('root')).render(<React.StrictMode><MotionConfig reducedMotion="user"><App/></MotionConfig></React.StrictMode>);
