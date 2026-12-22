// What the News list and Past news say (#1817): Past news holds the posts whose "Current until"
// day has passed, kept for the record at their own addresses. Whole sentences, so a translation
// replaces a sentence, not a fragment; a `noun` is the plural "Load more" names ("Load more past
// posts", "That's all 13 past posts").
export const NEWS_MESSAGES = {
  'news.list.eyebrow': 'News',
  'news.list.pageEyebrow': 'News · Page {page}',
  'news.list.title': 'News & Updates',
  'news.list.pageTitle': 'News & Updates — Page {page}',
  'news.list.metaDescription': 'Latest news and updates from the Sprecher East neighborhood.',
  'news.list.backLink': 'Back to the latest news',
  'news.list.empty': 'No news posts yet.',
  'news.list.emptyHint': 'Check back soon.',
  'news.list.noun': 'posts',
  'news.pastNews.eyebrow': 'News',
  'news.pastNews.pageEyebrow': 'Past news · Page {page}',
  'news.pastNews.title': 'Past News',
  'news.pastNews.pageTitle': 'Past News — Page {page}',
  'news.pastNews.description': 'News whose date has passed, kept here for the record.',
  'news.pastNews.metaDescription':
    'Past news from the Sprecher East neighborhood, kept for the record. Each post keeps its link.',
  'news.pastNews.backLink': 'Back to past news',
  'news.pastNews.link': 'See past news',
  'news.pastNews.empty': 'No past news yet.',
  'news.pastNews.emptyHint': 'News moves here once its date has passed.',
  'news.pastNews.noun': 'past posts',
} as const
