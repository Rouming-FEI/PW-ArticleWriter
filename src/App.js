import { useState, useEffect, useRef } from '@wordpress/element';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter';
import { oneDark } from 'react-syntax-highlighter/dist/esm/styles/prism';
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

    // Advanced Meta Data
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

    // Add Category State
    const [isAddingCat, setIsAddingCat] = useState(false);
    const [newCatName, setNewCatName] = useState('');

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
            alert("无法访问 WordPress 媒体库。");
            return;
        }

        const exactFrame = wp.media({
            title: '选择特色图片',
            library: { type: 'image' },
            button: { text: '设置为特色图片' },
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
                console.error("Tags Error: " + name, e);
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

            alert(isNew ? '发布成功！' : '更新成功！');
        } catch (error) {
            console.error(error);
            alert('保存失败: ' + (error.message || '未知错误'));
        } finally {
            setIsSaving(false);
        }
    };

    // Create Category
    const handleCreateCategory = async () => {
        if (!newCatName.trim()) return;
        try {
            const newCat = await apiFetch({
                path: '/wp/v2/categories',
                method: 'POST',
                data: { name: newCatName }
            });
            setCategories([...categories, newCat]);
            setSelectedCategories([...selectedCategories, newCat.id]);
            setNewCatName('');
            setIsAddingCat(false);
        } catch (error) {
            alert('创建分类失败: ' + error.message);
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

    // Import/Export Handlers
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
            alert('不支持的文件类型，请选择 .docx 或 .md 文件');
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
            {/* Sidebar TOC */}
            <div className="pw-sidebar">
                <div className="pw-sidebar-header">
                    <a href="edit.php" className="pw-back-btn" title="返回 WordPress 后台">←</a>
                    <span>大纲</span>
                    <div style={{ width: 24 }}></div>
                </div>
                <div className="pw-toc">
                    {toc.length === 0 && <div style={{ padding: '10px', color: 'var(--pw-text-secondary)', fontSize: '12px' }}>未检测到标题</div>}
                    {toc.map((heading, i) => (
                        <div key={i} className="pw-toc-item" data-level={heading.level}>{heading.text}</div>
                    ))}
                </div>
                <div className="pw-theme-toggle" onClick={toggleTheme}>
                    <span>{theme === 'light' ? '🌙 深色模式' : '☀️ 浅色模式'}</span>
                </div>
            </div>

            {/* Main Area */}
            <div className="pw-main">
                <div className="pw-main-header">
                    <div className="pw-toolbar-left" style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                        <label className="pw-btn pw-btn-icon" style={{ cursor: 'pointer', margin: 0 }}>
                            <IconImport />
                            <span>导入 Word/MD</span>
                            <input type="file" onChange={handleFileUpload} style={{ display: 'none' }} accept=".docx,.md" />
                        </label>
                        <button className="pw-btn pw-btn-icon" onClick={handleExportMD}>
                            <IconExport />
                            <span>导出 MD</span>
                        </button>
                        <button className="pw-btn pw-btn-icon" onClick={handleExportPDF}>
                            <IconPDF />
                            <span>导出 PDF</span>
                        </button>
                    </div>

                    <div className="pw-toolbar-right" style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                        <button className={`pw-btn pw-btn-icon ${showPreview ? 'active' : ''}`} onClick={() => setShowPreview(!showPreview)} title={showPreview ? "关闭预览" : "开启预览"}>
                            <IconPreview />
                            <span>{showPreview ? '预览开启' : '预览关闭'}</span>
                        </button>
                        <button className="primary pw-btn-icon" onClick={handleSave} disabled={isSaving}>
                            <IconSave />
                            <span>{isSaving ? '正在保存...' : '发布'}</span>
                        </button>
                        <div style={{ width: '1px', height: '20px', background: 'var(--pw-border-color)', margin: '0 8px' }}></div>
                        <button className={`pw-btn pw-btn-icon ${showSettings ? 'active' : ''}`} onClick={() => setShowSettings(!showSettings)} title="文章设置">
                            <IconSettings />
                        </button>
                    </div>
                </div>

                <div className="pw-body-row" style={{ flex: 1, display: 'flex', overflow: 'hidden' }}>
                    <div className={`pw-content-wrapper ${showPreview ? 'split-view' : 'single-view'}`}>
                        <div className="pw-pane pw-editor-pane">
                            <input type="text" value={title} onChange={(e) => setTitle(e.target.value)} className="pw-edit-title-input" placeholder="输入文章标题..." />
                            <textarea className="pw-textarea" value={content} onChange={(e) => setContent(e.target.value)} placeholder="在此使用 Markdown 格式输入内容..." />
                        </div>

                        {showPreview && (
                            <div className="pw-pane pw-preview-pane">
                                <div className="pw-preview" ref={previewRef}>
                                    <div className="pw-doc-meta">
                                        <div className="pw-doc-title-display">{title || '无标题文档'}</div>
                                    </div>
                                    <ReactMarkdown
                                        remarkPlugins={[remarkGfm]}
                                        components={{
                                            code({ node, inline, className, children, ...props }) {
                                                const match = /language-(\w+)/.exec(className || '')
                                                return !inline && match ? (
                                                    <SyntaxHighlighter
                                                        {...props}
                                                        children={String(children).replace(/\n$/, '')}
                                                        style={oneDark}
                                                        language={match[1]}
                                                        PreTag="div"
                                                    />
                                                ) : (
                                                    <code className={className} {...props}>
                                                        {children}
                                                    </code>
                                                )
                                            }
                                        }}
                                    >
                                        {content}
                                    </ReactMarkdown>
                                </div>
                            </div>
                        )}
                    </div>

                    {showSettings && (
                        <div className="pw-settings-sidebar">
                            {/* Summary / Status */}
                            <div className="pw-settings-section">
                                <h3 className="pw-section-title">文章属性</h3>
                                <div className="pw-form-row">
                                    <label>当前状态</label>
                                    <select value={status} onChange={(e) => setStatus(e.target.value)} className="pw-select">
                                        <option value="draft">草稿</option>
                                        <option value="publish">已发布</option>
                                        <option value="private">私密</option>
                                        <option value="pending">待审核</option>
                                    </select>
                                </div>
                                <div className="pw-info-row">
                                    <span>发布时间</span>
                                    <span className="pw-info-val">立即发布</span>
                                </div>
                                <div className="pw-info-row">
                                    <span>固定链接 (Slug)</span>
                                    <input type="text" value={slug} onChange={e => setSlug(e.target.value)} className="pw-inline-input" placeholder="自动生成" />
                                </div>
                                <div className="pw-info-row">
                                    <span>作者</span>
                                    <span className="pw-info-val author">{authorName}</span>
                                </div>
                                <div className="pw-info-row">
                                    <span>评论权限</span>
                                    <select value={commentStatus} onChange={e => setCommentStatus(e.target.value)} className="pw-inline-select">
                                        <option value="open">开启</option>
                                        <option value="closed">关闭</option>
                                    </select>
                                </div>
                            </div>

                            {/* Categories */}
                            <div className="pw-settings-section">
                                <h3 className="pw-section-title">分类目录</h3>
                                <div className="pw-checkbox-list">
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
                                    {categories.length === 0 && <span style={{ fontSize: '12px', color: '#999' }}>加载分类中...</span>}
                                </div>

                                {isAddingCat ? (
                                    <div className="pw-add-cat-row">
                                        <input
                                            type="text"
                                            value={newCatName}
                                            onChange={(e) => setNewCatName(e.target.value)}
                                            placeholder="新分类名称"
                                            className="pw-input-small"
                                        />
                                        <button onClick={handleCreateCategory} className="pw-btn-small confirm">确定</button>
                                        <button onClick={() => setIsAddingCat(false)} className="pw-btn-small cancel">取消</button>
                                    </div>
                                ) : (
                                    <a href="#" className="pw-link-btn" onClick={(e) => { e.preventDefault(); setIsAddingCat(true); }}>+ 添加新分类</a>
                                )}
                            </div>

                            {/* Tags */}
                            <div className="pw-settings-section">
                                <h3 className="pw-section-title">标签</h3>
                                <div className="pw-form-group">
                                    <input
                                        type="text"
                                        className="pw-input"
                                        placeholder="输入标签，用逗号分隔"
                                        value={tagsInput}
                                        onChange={(e) => setTagsInput(e.target.value)}
                                    />
                                    <p className="pw-help-text">例如：教程, React, WordPress</p>
                                </div>
                            </div>

                            {/* Featured Image */}
                            <div className="pw-settings-section">
                                <h3 className="pw-section-title">特色图片</h3>
                                {featuredMediaUrl ? (
                                    <div className="pw-featured-image-preview">
                                        <img src={featuredMediaUrl} alt="Featured" />
                                        <button className="pw-remove-img-btn" onClick={() => { setFeaturedMediaId(0); setFeaturedMediaUrl(''); }}>移除图片</button>
                                    </div>
                                ) : (
                                    <div className="pw-featured-image-placeholder">
                                        <button className="pw-secondary-btn" onClick={openMediaLibrary}>设置特色图片</button>
                                    </div>
                                )}
                            </div>

                            {/* Excerpt */}
                            <div className="pw-settings-section">
                                <h3 className="pw-section-title">摘要</h3>
                                <textarea
                                    className="pw-textarea-small"
                                    placeholder="在此输入文章摘要（可选）..."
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
