import { useState, useEffect, useRef } from '@wordpress/element';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import TurndownService from 'turndown';
import mammoth from 'mammoth';
import { jsPDF } from 'jspdf';
import apiFetch from '@wordpress/api-fetch';

const App = () => {
    // Initialize with data from PHP
    const initialData = window.pwArticleWriterData || {};
    const [content, setContent] = useState(initialData.content || '');
    const [title, setTitle] = useState(initialData.title || '');
    const [postId, setPostId] = useState(initialData.postId || 0);
    const [viewMode, setViewMode] = useState('preview'); // 'edit', 'preview' (Simplifying to 2 modes for this design)
    const [theme, setTheme] = useState('light'); // 'light' or 'dark'
    const [isSaving, setIsSaving] = useState(false);
    const [toc, setToc] = useState([]);

    const previewRef = useRef(null);

    // Apply theme to body
    useEffect(() => {
        // Find the container and apply theme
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

    // Auto-save or Manual save to WordPress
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
                    status: 'publish' // or 'draft'
                }
            });

            if (isNew && response.id) {
                setPostId(response.id);
                // Update URL without reload to make it bookmarkable/refreshable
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
        document.body.appendChild(element); // Required for this to work in FireFox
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
                    <div style={{ width: 24 }}></div>{/* spacer */}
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
                    <label className="pw-btn" style={{ cursor: 'pointer', fontSize: '13px', marginRight: '10px' }}>
                        Import
                        <input type="file" onChange={handleFileUpload} style={{ display: 'none' }} accept=".docx,.md" />
                    </label>
                    <button onClick={handleExportMD}>Export MD</button>
                    <button onClick={handleExportPDF}>Export PDF</button>
                    <button onClick={() => setViewMode(viewMode === 'edit' ? 'preview' : 'edit')}>
                        {viewMode === 'edit' ? 'Preview Mode' : 'Edit Mode'}
                    </button>
                    <button className="primary" onClick={handleSave} disabled={isSaving}>
                        {isSaving ? 'Saving...' : 'Publish'}
                    </button>
                </div>

                <div className="pw-content-wrapper">
                    {viewMode === 'edit' && (
                        <div className="pw-pane">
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
                    )}

                    {viewMode === 'preview' && (
                        <div className="pw-pane">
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
                                    <div className="pw-license-bar">
                                        本文档遵循知识共享署名-非商业性使用-相同方式共享 (CC BY-NC-SA 4.0) 协议
                                    </div>
                                </div>
                                <ReactMarkdown remarkPlugins={[remarkGfm]}>
                                    {content}
                                </ReactMarkdown>
                            </div>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};

export default App;
