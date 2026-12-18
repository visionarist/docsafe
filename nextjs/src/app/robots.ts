import { MetadataRoute } from 'next'

export default function robots(): MetadataRoute.Robots {

  const disableIndexing = process.env.DISABLE_INDEXING === 'true'

  if (disableIndexing) {
    return {
      rules: {
        userAgent: '*',
        disallow: '/',
      },
    }
  }

  return {
    rules: {
      userAgent: '*',
      allow: '/',
    },
  }
}

