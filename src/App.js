import { useState, useEffect, useRef } from '@wordpress/element';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import TurndownService from 'turndown';
import mammoth from 'mammoth';
import { jsPDF } from 'jspdf';
import apiFetch from '@wordpress/api-fetch';
import { IconImport, IconExport, IconPDF, IconPreview, IconSave, IconSettings } from './components/Icons';

const App = () => {
    // Basic Data
    const initialData = window.pwArticleWriterData || {};
    const [content, setContent] = useState(initialData.content || '');
    const [title, setTitle] = useState(initialData.title || '');
    const [postId, setPostId] = useState(initialData.postId || 0);
    const [showPreview, setShowPreview] = useState(true);
    const [showSettings, setShowSettings] = useState(false);
    const [theme, setTheme] = useState('light');
    const [isSaving, setIsSaving] = useState(false);
    const [toc, setToc] = useState([]);

    // Advanced Meta Data (matching Image 4)
    const [status, setStatus] = useState('draft');
    const [slug, setSlug] = useState('');
    const [authorName, setAuthorName] = useState(initialData.author || '');
    const [commentStatus, setCommentStatus] = useState('open'); // 'open' or 'closed'
    const [date, setDate] = useState(initialData.date || ''); // Display string
    const [categories, setCategories] = useState([]); // List of {id, name, parent}
    const [selectedCategories, setSelectedCategories] = useState([]); // Array of IDs
    const [tagsInput, setTagsInput] = useState(''); // Comma separated string
    const [featuredMediaId, setFeaturedMediaId] = useState(0);
    const [featuredMediaUrl, setFeaturedMediaUrl] = useState('');
    const [excerpt, setExcerpt] = useState('');

    const previewRef = useRef(null);

    // Apply theme
    useEffect(() => {
        const app = document.getElementById('pw-article-writer-app');
        if (app) app.setAttribute('data-theme', theme);
    }, [theme]);

    // Initial Data Fetch
    useEffect(() => {
        const fetchData = async () => {
            try {
                // 1. Fetch Categories
                const cats = await apiFetch({ path: '/wp/v2/categories?per_page=100' });
                setCategories(cats);

                // 2. Fetch Post Details if editing
                if (postId > 0) {
                    const post = await apiFetch({ path: `/wp/v2/posts/${postId}` });
                    setSlug(post.slug);
                    setStatus(post.status);
                    setCommentStatus(post.comment_status);
                    setExcerpt(post.excerpt.raw || '');
                    setSelectedCategories(post.categories || []);

                    // Fetch Tags for this post
                    if (post.tags && post.tags.length > 0) {
                        const tagsData = await apiFetch({ path: `/wp/v2/tags?include=${post.tags.join(',')}` });
                        setTagsInput(tagsData.map(t => t.name).join(', '));
                    }

                    // Fetch Featured Image
                    if (post.featured_media > 0) {
                        setFeaturedMediaId(post.featured_media);
                        const media = await apiFetch({ path: `/wp/v2/media/${post.featured_media}` });
                        setFeaturedMediaUrl(media.source_url);
                    }
                } else {
                    // Defaults for new post
                    // Set default category if exists (usually ID 1)
                    setSelectedCategories([1]);
                }
            } catch (err) {
                console.error("Error loading data", err);
            }
        };
        fetchData();
    }, [postId]);

    // Generate TOC
    useEffect(() => {
        const lines = content.split('\n');
        const headings = [];
        lines.forEach((line, index) => {
            const match = line.match(/^(#{1,6})\s+(.*)$/);
            if (match) {
                headings.push({
                    level: match[1].length,
                    text: match[2]
                });
            }
        });
        setToc(headings);
    }, [content]);

    // Handle Media Upload/Selection
    const openMediaLibrary = () => {
        if (typeof wp === 'undefined' || !wp.media) {
            alert("WordPress Media Library not available.");
            return;
        }

        const exactFrame = wp.media({
            title: 'Select Featured Image',
            library: { type: 'image' },
            button: { text: 'Set Featured Image' },
            multiple: false
        });

        exactFrame.on('select', () => {
            const attachment = exactFrame.state().get('selection').first().toJSON();
            setFeaturedMediaId(attachment.id);
            setFeaturedMediaUrl(attachment.url);
        });

        exactFrame.open();
    };

    // Helper: Process tags from string to IDs
    const processTags = async () => {
        if (!tagsInput.trim()) return [];
        const names = tagsInput.split(',').map(s => s.trim()).filter(s => s);
        const tagIds = [];

        for (const name of names) {
            // Check if exists
            try {
                const existing = await apiFetch({ path: `/wp/v2/tags?search=${name}` });
                const exactMatch = existing.find(t => t.name.toLowerCase() === name.toLowerCase());

                if (exactMatch) {
                    tagIds.push(exactMatch.id);
                } else {
                    // Create new
                    const newTag = await apiFetch({
                        path: '/wp/v2/tags',
                        method: 'POST',
                        data: { name: name }
                    });
                    tagIds.push(newTag.id);
                }
            } catch (e) {
                console.error("Error processing tag: " + name, e);
            }
        }
        return tagIds;
    };

    // Save
    const handleSave = async () => {
        setIsSaving(true);
        try {
            const tagIds = await processTags();
            const isNew = postId === 0;
            const path = isNew ? '/wp/v2/posts' : `/wp/v2/posts/${postId}`;

            const data = {
                title,
                content,
                status,
                categories: selectedCategories,
                tags: tagIds,
                excerpt: excerpt,
                comment_status: commentStatus,
                featured_media: featuredMediaId,
                slug: slug
            };

            const response = await apiFetch({
                path: path,
                method: 'POST',
                data: data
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

    // Handle Category Toggle
    const toggleCategory = (catId) => {
        if (selectedCategories.includes(catId)) {
            setSelectedCategories(selectedCategories.filter(id => id !== catId));
        } else {
            setSelectedCategories([...selectedCategories, catId]);
        }
    };

    // Import/Export Handlers (Same as before)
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
            alert('Unsupported file type.');
        }
    };

    // Export PDF
    const handleExportPDF = () => {
        if (!previewRef.current) return;
        const doc = new jsPDF();
        doc.html(previewRef.current, {
            callback: function (doc) { doc.save('document.pdf'); },
            x: 10, y: 10, width: 190, windowWidth: 800
        });
    };

    // Export MD
    const handleExportMD = () => {
        const element = document.createElement('a');
        const file = new Blob([content], { type: 'text/markdown' });
        element.href = URL.createObjectURL(file);
        element.download = 'document.md';
        document.body.appendChild(element);
        element.click();
    };

    const toggleTheme = () => setTheme(theme === 'light' ? 'dark' : 'light');

    return (
        <div id="pw-article-writer-app" style={{ height: '100vh', display: 'flex' }}>
            {/* Sidebar TOC - Unchanged */}
            <div className="pw-sidebar">
                <div className="pw-sidebar-header">
                    <a href="edit.php" className="pw-back-btn" title="Back">←</a>
                    <span>Outline</span>
                    <div style={{ width: 24 }}></div>
                </div>
                <div className="pw-toc">
                    {toc.length === 0 && <div style={{ padding: '10px', color: 'var(--pw-text-secondary)', fontSize: '12px' }}>No headings found</div>}
                    {toc.map((heading, i) => (
                        <div key={i} className="pw-toc-item" data-level={heading.level}>{heading.text}</div>
                    ))}
                </div>
                <div className="pw-theme-toggle" onClick={toggleTheme}>
                    <span>{theme === 'light' ? '🌙 Dark Mode' : '☀️ Light Mode'}</span>
                </div>
            </div>

            {/* Main Area */}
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
                        <button className={`pw-btn pw-btn-icon ${showPreview ? 'active' : ''}`} onClick={() => setShowPreview(!showPreview)} title={showPreview ? "Collapse" : "Show"}>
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
                            <input type="text" value={title} onChange={(e) => setTitle(e.target.value)} className="pw-edit-title-input" placeholder="Article Title" />
                            <textarea className="pw-textarea" value={content} onChange={(e) => setContent(e.target.value)} placeholder="Start writing in Markdown..." />
                        </div>

                        {showPreview && (
                            <div className="pw-pane pw-preview-pane">
                                <div className="pw-preview" ref={previewRef}>
                                    <div className="pw-doc-meta">
                                        <div className="pw-doc-title-display">{title || 'Untitled Document'}</div>
                                    </div>
                                    <ReactMarkdown remarkPlugins={[remarkGfm]}>{content}</ReactMarkdown>
                                </div>
                            </div>
                        )}
                    </div>

                    {showSettings && (
                        <div className="pw-settings-sidebar">
                            {/* Summary / Status */}
                            <div className="pw-settings-section">
                                <div className="pw-form-group">
                                    <label>Status</label>
                                    <select value={status} onChange={(e) => setStatus(e.target.value)} className="pw-select">
                                        <option value="draft">Draft (草稿)</option>
                                        <option value="publish">Public (公开)</option>
                                        <option value="private">Private (私有)</option>
                                        <option value="pending">Pending (等待复审)</option>
                                    </select>
                                </div>
                                <div className="pw-info-row" style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', marginBottom: '8px' }}>
                                    <span style={{ color: 'var(--pw-text-secondary)' }}>Publish</span>
                                    <a href="#" style={{ color: 'var(--pw-accent-color)', textDecoration: 'none' }}>Immediately</a>
                                </div>
                                <div className="pw-info-row" style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', marginBottom: '8px' }}>
                                    <span style={{ color: 'var(--pw-text-secondary)' }}>Slug (别名)</span>
                                    <input type="text" value={slug} onChange={e => setSlug(e.target.value)} style={{ border: 'none', borderBottom: '1px solid var(--pw-border-color)', width: '60px', textAlign: 'right', background: 'transparent', color: 'var(--pw-accent-color)' }} />
                                </div>
                                <div className="pw-info-row" style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', marginBottom: '8px' }}>
                                    <span style={{ color: 'var(--pw-text-secondary)' }}>Author</span>
                                    <a href="#" style={{ color: 'var(--pw-accent-color)', textDecoration: 'none' }}>{authorName || 'User'}</a>
                                </div>
                                <div className="pw-info-row" style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', marginBottom: '8px' }}>
                                    <span style={{ color: 'var(--pw-text-secondary)' }}>Discussion</span>
                                    <div style={{ display: 'flex', gap: '5px' }}>
                                        <select value={commentStatus} onChange={e => setCommentStatus(e.target.value)} style={{ border: 'none', color: 'var(--pw-accent-color)', background: 'transparent', fontSize: '13px', cursor: 'pointer' }}>
                                            <option value="open">Open</option>
                                            <option value="closed">Closed</option>
                                        </select>
                                    </div>
                                </div>
                            </div>

                            {/* Categories */}
                            <div className="pw-settings-section">
                                <h3>Classification</h3>
                                <div className="pw-checkbox-list" style={{ maxHeight: '200px', overflowY: 'auto' }}>
                                    {categories.map(cat => (
                                        <label key={cat.id} className="pw-checkbox-item">
                                            <input
                                                type="checkbox"
                                                checked={selectedCategories.includes(cat.id)}
                                                onChange={() => toggleCategory(cat.id)}
                                            />
                                            <span>{cat.name}</span>
                                        </label>
                                    ))}
                                    {categories.length === 0 && <span style={{ fontSize: '12px', color: '#999' }}>Loading categories...</span>}
                                    <a href="#" className="pw-link-btn" onClick={(e) => e.preventDefault()}>+ Add Category</a>
                                </div>
                            </div>

                            {/* Tags */}
                            <div className="pw-settings-section">
                                <h3>Tags</h3>
                                <div className="pw-form-group">
                                    <label>Add Tags</label>
                                    <input
                                        type="text"
                                        className="pw-input"
                                        placeholder="Separate with commas"
                                        value={tagsInput}
                                        onChange={(e) => setTagsInput(e.target.value)}
                                    />
                                    <p className="pw-help-text">Separate tags with commas.</p>
                                </div>
                            </div>

                            {/* Featured Image */}
                            <div className="pw-settings-section">
                                <h3>Featured Image</h3>
                                {featuredMediaUrl ? (
                                    <div style={{ marginBottom: '10px' }}>
                                        <img src={featuredMediaUrl} alt="Featured" style={{ width: '100%', height: 'auto', borderRadius: '4px', border: '1px solid var(--pw-border-color)' }} />
                                        <button className="pw-secondary-btn" onClick={() => { setFeaturedMediaId(0); setFeaturedMediaUrl(''); }} style={{ marginTop: '8px', width: '100%' }}>Remove Featured Image</button>
                                    </div>
                                ) : (
                                    <div className="pw-featured-image-placeholder">
                                        <button className="pw-secondary-btn" onClick={openMediaLibrary}>Set Featured Image</button>
                                    </div>
                                )}
                            </div>

                            {/* Excerpt */}
                            <div className="pw-settings-section">
                                <h3>Excerpt</h3>
                                <textarea
                                    className="pw-textarea-small"
                                    placeholder="Write an excerpt (optional)..."
                                    rows={3}
                                    value={excerpt}
                                    onChange={(e) => setExcerpt(e.target.value)}
                                ></textarea>
                            </div>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};

export default App;
