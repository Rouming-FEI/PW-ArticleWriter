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
		add_action( 'add_meta_boxes', array( $this, 'register_editor_meta_box' ) );
		// Disable default editor for posts when this plugin is active
		// Note: In a real production plugin, you might want a settings page to toggle this.
		add_action( 'init', array( $this, 'disable_content_editor' ) );
        add_action( 'edit_form_after_title', array( $this, 'render_app_container' ) );
	}

    public function disable_content_editor() {
        // Disabling the editor for 'post' type. Add other types if necessary.
        remove_post_type_support( 'post', 'editor' );
    }

	public function enqueue_assets( $hook ) {
		// Only load on post edit screens
		global $post;
		if ( ! $post || 'post' !== $post->post_type ) {
			return;
		}
        if ( 'post.php' !== $hook && 'post-new.php' !== $hook ) {
            return;
        }

		$asset_file = include( plugin_dir_path( __FILE__ ) . 'build/index.asset.php' );

		wp_enqueue_script(
			'pw-article-writer',
			plugins_url( 'build/index.js', __FILE__ ),
			$asset_file['dependencies'],
			$asset_file['version'],
			true
		);

		wp_enqueue_style(
			'pw-article-writer-css',
			plugins_url( 'build/index.css', __FILE__ ),
			array(),
			$asset_file['version']
		);
        
        // Pass post data to JS
        wp_localize_script( 'pw-article-writer', 'pwArticleWriterData', array(
            'postId' => $post->ID,
            'nonce'  => wp_create_nonce( 'wp_rest' ),
            'content' => $post->post_content,
            'title' => $post->post_title,
        ) );
	}

    public function render_app_container( $post ) {
        if ( 'post' !== $post->post_type ) {
            return;
        }
        echo '<div id="pw-article-writer-app"></div>';
        // Hide the default title input if we want to replace it too, but usually keeping WP title is safer.
        // We will just replace the content area.
    }

	public function register_editor_meta_box() {
		// We could use a meta box, but 'edit_form_after_title' action is often better for a full-width editor experience.
	}
}

new PW_Article_Writer();
