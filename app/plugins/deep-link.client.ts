import { onOpenUrl } from '@tauri-apps/plugin-deep-link'

export default defineNuxtPlugin(() => {
  const router = useRouter()

  // Listen for deep link events
  onOpenUrl(async (urls) => {
    for (const url of urls) {
      console.log('Deep link received:', url)

      // Parse the URL
      try {
        const parsedUrl = new URL(url)

        // Handle Spotify OAuth callback - redirect to callback page with params
        if (parsedUrl.host === 'callback' || parsedUrl.pathname === '/callback') {
          const code = parsedUrl.searchParams.get('code')
          const state = parsedUrl.searchParams.get('state')
          const error = parsedUrl.searchParams.get('error')

          // Navigate to callback page with the query params
          // The callback page will handle the actual token exchange
          router.push({
            path: '/callback',
            query: {
              ...(code && { code }),
              ...(state && { state }),
              ...(error && { error }),
            },
          })
        }
      }
      catch (e) {
        console.error('Failed to parse deep link URL:', e)
      }
    }
  })
})
