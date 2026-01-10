import { createRoot } from '@wordpress/element';
import App from './App';
import './style.scss';

const container = document.getElementById('pw-article-writer-root');

if (container) {
    const root = createRoot(container);
    root.render(<App />);
}
