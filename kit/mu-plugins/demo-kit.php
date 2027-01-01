<?php
/**
 * Plugin Name: Demo kit setup
 * Only in the throwaway WordPress that kit/start.sh runs. Nothing in it shows on any screen.
 *
 * resetStyles() uses this to take the site's styles back to how the theme made them, with no history. WordPress
 * itself cannot forget its style revisions, so a flow run twice would show "3 Revisions" in Styles where a
 * person doing it for the first time sees one.
 */
add_action( 'rest_api_init', function () {
	register_rest_route( 'demo-kit/v1', '/styles', array(
		'methods'             => 'DELETE',
		'permission_callback' => function () { return current_user_can( 'edit_theme_options' ); },
		'callback'            => function () {
			$id   = WP_Theme_JSON_Resolver::get_user_global_styles_post_id();
			$gone = 0;
			foreach ( wp_get_post_revisions( $id, array( 'check_enabled' => false ) ) as $revision ) {
				if ( wp_delete_post_revision( $revision ) ) { $gone++; }
			}
			return array( 'id' => $id, 'revisions' => $gone );
		},
	) );
} );
