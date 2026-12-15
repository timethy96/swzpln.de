import type { Handle } from '@sveltejs/kit';
import { sequence } from '@sveltejs/kit/hooks';
import { paraglideMiddleware } from '$lib/paraglide/server';
import { env } from '$env/dynamic/public';
import { env as privateEnv } from '$env/dynamic/private';

const handleParaglide: Handle = ({ event, resolve }) =>
	paraglideMiddleware(
		event.request,
		({ request, locale }) => {
			event.request = request;

			return resolve(event, {
				transformPageChunk: ({ html }) => html.replace('%paraglide.lang%', locale)
			});
		},
		{ effectiveRequestUrl: event.url }
	);

const handleSecurityHeaders: Handle = async ({ event, resolve }) => {
	const response = await resolve(event);
	// Shop: Lifestyle-Bilder im Fertig-Dialog (DownloadButton)
	const shopUrl = env.PUBLIC_SHOP_URL || 'https://shop.swzpln.de';
	// Einbetten in fremde Seiten (z. B. Büroplattform): FRAME_ANCESTORS="https://a.example https://*.b.example"
	const frameAncestors = privateEnv.FRAME_ANCESTORS?.replaceAll(',', ' ').trim();

	// Transport security (HSTS) should be set by the reverse proxy (nginx/Caddy/Traefik)
	if (!frameAncestors) response.headers.set('X-Frame-Options', 'SAMEORIGIN');
	response.headers.set('X-Content-Type-Options', 'nosniff');
	response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
	response.headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=(self)');
	response.headers.set(
		'Content-Security-Policy',
		[
			"default-src 'self'",
			// Scripts: self + inline needed for Svelte/SvelteKit hydration & structured data
			"script-src 'self' 'unsafe-inline'",
			// Styles: self + inline needed for Svelte component styles & MapLibre GL
			"style-src 'self' 'unsafe-inline'",
			// Images: self + tile servers + data URIs (MapLibre markers/icons)
			`img-src 'self' data: blob: https://*.basemaps.cartocdn.com https://tile.openstreetmap.org ${shopUrl}`,
			// Fonts: self
			"font-src 'self'",
			// Connect: APIs used by the app
			`connect-src 'self' https://basemaps.cartocdn.com https://*.basemaps.cartocdn.com https://tile.openstreetmap.org https://overpass.private.coffee https://overpass-api.de https://api.opentopodata.org https://photon.komoot.io ${shopUrl} blob:`,
			// Workers: self + blob (Web Workers for export processing)
			"worker-src 'self' blob:",
			// Child/frame: none (no iframes needed)
			"frame-src 'none'",
			...(frameAncestors ? [`frame-ancestors 'self' ${frameAncestors}`] : []),
			// Object: none
			"object-src 'none'",
			// Base URI: self
			"base-uri 'self'",
			// Form action: self
			"form-action 'self'",
			// Upgrade HTTP to HTTPS
			'upgrade-insecure-requests'
		].join('; ')
	);

	return response;
};

export const handle: Handle = sequence(handleParaglide, handleSecurityHeaders);
