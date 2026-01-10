import { useState, useEffect, useRef } from '@wordpress/element';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import TurndownService from 'turndown';
import mammoth from 'mammoth';
import { jsPDF } from 'jspdf';
import apiFetch from '@wordpress/api-fetch';
import { IconImport, IconExport, IconPDF, IconPreview, IconSave, IconSettings } from './components/Icons';

const App = () => {
    // Initialize with data from PHP
    const initialData = window.pwArticleWriterData || {};
    const [content, setContent] = useState(initialData.content || '');
    const [title, setTitle] = useState(initialData.title || '');
    const [postId, setPostId] = useState(initialData.postId || 0);
    const [showPreview, setShowPreview] = useState(true);
    const [showSettings, setShowSettings] = useState(false);
    const [theme, setTheme] = useState('light'); // 'light' or 'dark'
    const [isSaving, setIsSaving] = useState(false);
    const [toc, setToc] = useState([]);

    // Sidebar Data States (Mocked for UI as per request)
    const [status, setStatus] = useState('draft');
    const [tags, setTags] = useState('');

    const previewRef = useRef(null);

    // Apply theme to body
    useEffect(() => {
        const app = document.getElementById('pw-article-writer-app');
        if (app) app.setAttribute('data-theme', theme);
    }, [theme]);

    // Generate TOC
    useEffect(() => {
        const lines = content.split('\n');
        const headings = [];
        lines.forEach((line, index) => {
            const match = line.match(/^(#{1,6})\s+(.*)$/);
            if (match) {
                headings.push({
                    level: match[1].length,
                    text: match[2],
                    id: `heading-${index}`
                });
            }
        });
        setToc(headings);
    }, [content]);

    // Save
    const handleSave = async () => {
        setIsSaving(true);
        try {
            const isNew = postId === 0;
            const path = isNew ? '/wp/v2/posts' : `/wp/v2/posts/${postId}`;

            const response = await apiFetch({
                path: path,
                method: 'POST',
                data: {
                    title: title,
                    content: content,
                    status: 'publish'
                }
            });

            if (isNew && response.id) {
                setPostId(response.id);
                const newUrl = new URL(window.location);
                newUrl.searchParams.set('post_id', response.id);
                window.history.pushState({}, '', newUrl);
            }

            alert(isNew ? 'Published successfully!' : 'Updated successfully!');
        } catch (error) {
            console.error(error);
            alert('Save failed: ' + (error.message || 'Unknown error'));
        } finally {
            setIsSaving(false);
        }
    };

    // Import File
    const handleFileUpload = async (event) => {
        const file = event.target.files[0];
        if (!file) return;

        if (file.name.endsWith('.docx')) {
            const arrayBuffer = await file.arrayBuffer();
            const result = await mammoth.convertToHtml({ arrayBuffer });
            const turndownService = new TurndownService();
            const markdown = turndownService.turndown(result.value);
            setContent(markdown);
        } else if (file.name.endsWith('.md')) {
            const text = await file.text();
            setContent(text);
        } else {
            alert('Unsupported file type. Please upload .docx or .md');
        }
    };

    // Export PDF
    const handleExportPDF = () => {
        if (!previewRef.current) return;
        const doc = new jsPDF();
        doc.html(previewRef.current, {
            callback: function (doc) {
                doc.save('document.pdf');
            },
            x: 10,
            y: 10,
            width: 190,
            windowWidth: 800
        });
    };

    // Export Markdown
    const handleExportMD = () => {
        const element = document.createElement('a');
        const file = new Blob([content], { type: 'text/markdown' });
        element.href = URL.createObjectURL(file);
        element.download = 'document.md';
        document.body.appendChild(element);
        element.click();
    };

    const toggleTheme = () => {
        setTheme(theme === 'light' ? 'dark' : 'light');
    };

    return (
        <div id="pw-article-writer-app" style={{ height: '100vh', display: 'flex' }}>
            {/* Left Sidebar TOC */}
            <div className="pw-sidebar">
                <div className="pw-sidebar-header">
                    <a href="edit.php" className="pw-back-btn" title="Back to WordPress">←</a>
                    <span>Outline</span>
                    <div style={{ width: 24 }}></div>
                </div>
                <div className="pw-toc">
                    {toc.length === 0 && <div style={{ padding: '10px', color: 'var(--pw-text-secondary)', fontSize: '12px' }}>No headings found</div>}
                    {toc.map((heading, i) => (
                        <div key={i} className="pw-toc-item" data-level={heading.level}>
                            {heading.text}
                        </div>
                    ))}
                </div>
                <div className="pw-theme-toggle" onClick={toggleTheme}>
                    <span>{theme === 'light' ? '🌙 Dark Mode' : '☀️ Light Mode'}</span>
                </div>
            </div>

            {/* Main Content Area */}
            <div className="pw-main">
                <div className="pw-main-header">
                    <div className="pw-toolbar-left" style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                        <label className="pw-btn pw-btn-icon" style={{ cursor: 'pointer', margin: 0 }}>
                            <IconImport />
                            <span>Import</span>
                            <input type="file" onChange={handleFileUpload} style={{ display: 'none' }} accept=".docx,.md" />
                        </label>
                        <button className="pw-btn pw-btn-icon" onClick={handleExportMD}>
                            <IconExport />
                            <span>Export MD</span>
                        </button>
                        <button className="pw-btn pw-btn-icon" onClick={handleExportPDF}>
                            <IconPDF />
                            <span>Export PDF</span>
                        </button>
                    </div>

                    <div className="pw-toolbar-right" style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                        <button className={`pw-btn pw-btn-icon ${showPreview ? 'active' : ''}`} onClick={() => setShowPreview(!showPreview)} title={showPreview ? "Collapse Preview" : "Show Preview"}>
                            <IconPreview />
                            <span>{showPreview ? 'Preview On' : 'Preview Off'}</span>
                        </button>
                        <button className="primary pw-btn-icon" onClick={handleSave} disabled={isSaving}>
                            <IconSave />
                            <span>{isSaving ? 'Saving...' : 'Publish'}</span>
                        </button>
                        <div style={{ width: '1px', height: '20px', background: 'var(--pw-border-color)', margin: '0 8px' }}></div>
                        <button className={`pw-btn pw-btn-icon ${showSettings ? 'active' : ''}`} onClick={() => setShowSettings(!showSettings)} title="Settings">
                            <IconSettings />
                        </button>
                    </div>
                </div>

                <div className="pw-body-row" style={{ flex: 1, display: 'flex', overflow: 'hidden' }}>
                    <div className={`pw-content-wrapper ${showPreview ? 'split-view' : 'single-view'}`}>
                        <div className="pw-pane pw-editor-pane">
                            <input
                                type="text"
                                value={title}
                                onChange={(e) => setTitle(e.target.value)}
                                className="pw-edit-title-input"
                                placeholder="Article Title"
                            />
                            <textarea
                                className="pw-textarea"
                                value={content}
                                onChange={(e) => setContent(e.target.value)}
                                placeholder="Start writing directly in Markdown..."
                            />
                        </div>

                        {showPreview && (
                            <div className="pw-pane pw-preview-pane">
                                <div className="pw-preview" ref={previewRef}>
                                    <div className="pw-doc-meta">
                                        <div className="pw-doc-title-display">{title || 'Untitled Document'}</div>
                                        <div className="pw-doc-info">
                                            <div className="pw-avatar-placeholder">
                                                <span>{initialData.author ? initialData.author.charAt(0).toUpperCase() : 'U'}</span>
                                            </div>
                                            <span style={{ fontWeight: 500, color: 'var(--pw-text-primary)' }}>{initialData.author || 'Author'}</span>
                                            <span>|</span>
                                            <span>{initialData.date || 'Just now'}</span>
                                        </div>
                                    </div>
                                    <ReactMarkdown remarkPlugins={[remarkGfm]}>
                                        {content}
                                    </ReactMarkdown>
                                </div>
                            </div>
                        )}
                    </div>

                    {showSettings && (
                        <div className="pw-settings-sidebar">
                            <div className="pw-settings-section">
                                <h3>Status & Visibility</h3>
                                <div className="pw-form-group">
                                    <label>Status</label>
                                    <select value={status} onChange={(e) => setStatus(e.target.value)} className="pw-select">
                                        <option value="draft">Draft</option>
                                        <option value="publish">Public</option>
                                        <option value="private">Private</option>
                                    </select>
                                </div>
                                <div className="pw-form-group">
                                    <label>Author</label>
                                    <div className="pw-static-value">{initialData.author || 'User'}</div>
                                </div>
                            </div>

                            <div className="pw-settings-section">
                                <h3>Categories</h3>
                                <div className="pw-checkbox-list">
                                    {['Technology', 'Life', 'Tutorials', 'Uncategorized'].map(cat => (
                                        <label key={cat} className="pw-checkbox-item">
                                            <input type="checkbox" defaultChecked={cat === 'Uncategorized'} />
                                            <span>{cat}</span>
                                        </label>
                                    ))}
                                    <a href="#" className="pw-link-btn">+ Add New Category</a>
                                </div>
                            </div>

                            <div className="pw-settings-section">
                                <h3>Tags</h3>
                                <div className="pw-form-group">
                                    <label>Add Tags</label>
                                    <textarea
                                        className="pw-textarea-small"
                                        placeholder="Separate with commas"
                                        value={tags}
                                        onChange={(e) => setTags(e.target.value)}
                                        rows={2}
                                    />
                                    <p className="pw-help-text">Separate tags with commas.</p>
                                </div>
                            </div>

                            <div className="pw-settings-section">
                                <h3>Featured Image</h3>
                                <div className="pw-featured-image-placeholder">
                                    <button className="pw-secondary-btn">Set Featured Image</button>
                                </div>
                            </div>

                            <div className="pw-settings-section">
                                <h3>Excerpt</h3>
                                <textarea className="pw-textarea-small" placeholder="Write an excerpt (optional)..." rows={3}></textarea>
                            </div>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};

export default App;
