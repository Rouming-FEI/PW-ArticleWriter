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
    const [viewMode, setViewMode] = useState('split'); // edit, split, preview
    const [isSaving, setIsSaving] = useState(false);

    const previewRef = useRef(null);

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

        // Simple PDF export using jsPDF
        // For better results, html2canvas or specific PDF generators are needed.
        // Here we create a new PDF document.
        const doc = new jsPDF();

        // We can capture the HTML from previewRef
        doc.html(previewRef.current, {
            callback: function (doc) {
                doc.save('document.pdf');
            },
            x: 10,
            y: 10,
            width: 190, // target width in the PDF document
            windowWidth: 800 // window width in CSS pixels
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

    return (
        <div className="pw-article-writer-container">
            {/* Toolbar */}
            <div className="pw-toolbar">
                <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    className="pw-title-input"
                    placeholder="Enter article title..."
                    style={{ fontSize: '18px', border: 'none', background: 'transparent', flex: 1, outline: 'none', fontWeight: 600 }}
                />

                <div className="pw-actions">
                    <label className="pw-btn">
                        Import
                        <input type="file" onChange={handleFileUpload} style={{ display: 'none' }} accept=".docx,.md" />
                    </label>
                    <button onClick={handleExportMD}>Export MD</button>
                    <button onClick={handleExportPDF}>Export PDF</button>
                    <button onClick={() => setViewMode(viewMode === 'edit' ? 'split' : 'edit')}>
                        {viewMode === 'edit' ? 'Preview' : 'Editor Only'}
                    </button>
                    <button className="primary" onClick={handleSave} disabled={isSaving}>
                        {isSaving ? 'Saving...' : 'Publish / Update'}
                    </button>
                </div>
            </div>

            {/* Main Editor Area */}
            <div className="pw-editor-container" style={{ display: 'flex', height: 'calc(100vh - 100px)' }}>
                {(viewMode === 'edit' || viewMode === 'split') && (
                    <textarea
                        className="pw-textarea"
                        value={content}
                        onChange={(e) => setContent(e.target.value)}
                        placeholder="Start writing in Markdown..."
                        style={{ flex: 1, padding: '20px', resize: 'none', border: 'none', outline: 'none' }}
                    />
                )}

                {(viewMode === 'split' || viewMode === 'preview') && (
                    <div className="pw-preview" ref={previewRef} style={{ flex: 1, padding: '20px', overflowY: 'auto', background: '#fafafa', borderLeft: '1px solid #eee' }}>
                        <ReactMarkdown remarkPlugins={[remarkGfm]}>
                            {content}
                        </ReactMarkdown>
                    </div>
                )}
            </div>

            <div className="pw-statusbar">
                <span>Words: {content.length}</span>
                <span>Feishu Style Editor</span>
            </div>
        </div>
    );
};

export default App;
