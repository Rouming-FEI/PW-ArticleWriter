<?php
/**
 * Plugin Name: PW Article Writer
 * Plugin URI:  https://github.com/Rouming-FEI/PW-ArticleWriter
 * Description: A Feishu-style Markdown editor replacing the native WordPress editor. Supports Markdown, Word import, and PDF export.
 * Version:     1.0.0
 * Author:      Rouming-FEI
 * License:     GPLv2 or later
 * Text Domain: pw-article-writer
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

class PW_Article_Writer {

	public function __construct() {
		add_action( 'admin_enqueue_scripts', array( $this, 'enqueue_assets' ) );
        add_action( 'admin_menu', array( $this, 'add_admin_menu' ) );
	}

    public function add_admin_menu() {
        add_menu_page(
            __( 'Article Writer', 'pw-article-writer' ),
            __( 'Article Writer', 'pw-article-writer' ),
            'edit_posts',
            'pw-article-writer',
            array( $this, 'render_editor_page' ),
            'dashicons-edit',
            5
        );
    }
    
    public function render_editor_page() {
        echo '<div id="pw-article-writer-root"></div>';
    }

	public function enqueue_assets( $hook ) {
        // Only load on our plugin page
        if ( 'toplevel_page_pw-article-writer' !== $hook ) {
            return;
        }

		$asset_file = include( plugin_dir_path( __FILE__ ) . 'build/index.asset.php' );

        wp_enqueue_media(); // Enqueue WordPress Media Library

		wp_enqueue_script(
			'pw-article-writer',
			plugins_url( 'build/index.js', __FILE__ ),
			$asset_file['dependencies'],
			$asset_file['version'],
			true
		);

		wp_enqueue_style(
			'pw-article-writer-css',
			plugins_url( 'build/style-index.css', __FILE__ ),
			array(),
			$asset_file['version']
		);
        
        $post_id = isset($_GET['post_id']) ? intval($_GET['post_id']) : 0;
        $content = '';
        $title = '';
        $author_name = wp_get_current_user()->display_name;
        $date = date_i18n( get_option( 'date_format' ) );

        if ($post_id > 0) {
            $post = get_post($post_id);
            if ($post) {
                $content = $post->post_content;
                $title = $post->post_title;
                $author_id = $post->post_author;
                $author_name = get_the_author_meta('display_name', $author_id);
                $date = get_the_modified_date(get_option('date_format'), $post);
            }
        }

        // Pass post data to JS
        wp_localize_script( 'pw-article-writer', 'pwArticleWriterData', array(
            'postId' => $post_id,
            'nonce'  => wp_create_nonce( 'wp_rest' ),
            'content' => $content,
            'title' => $title,
            'author' => $author_name,
            'date' => $date,
        ) );
	}
}

new PW_Article_Writer();
