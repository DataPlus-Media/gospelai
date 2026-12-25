import profiles from './authorProfiles.json';

export const AUTHOR_PORTRAITS: Record<string, number> = {
  'Matthew Henry': require('@/assets/images/author-matthew-henry.jpg'),
  'J. C. Ryle': require('@/assets/images/author-jc-ryle.jpg'),
  'John Calvin': require('@/assets/images/author-john-calvin.jpg'),
  'Charles Spurgeon': require('@/assets/images/author-charles-spurgeon.jpg'),
  'A. W. Tozer': require('@/assets/images/author-aw-tozer.jpg'),
  'Martin Luther': require('@/assets/images/author-martin-luther.jpg'),
  'D. L. Moody': require('@/assets/images/author-dl-moody.jpg'),
  'F. B. Meyer': require('@/assets/images/author-fb-meyer.jpg'),
  'John Gill': require('@/assets/images/author-john-gill.jpg'),
};
export const AUTHOR_BIOS: Record<string, string> = Object.fromEntries(profiles.map(p => [p.name, `${p.years} · ${p.bio}`]));
export const AUTHOR_PHOTO_CREDITS: Record<string, { filename: string; url: string }> = Object.fromEntries(
  profiles.map(p => [p.name, { filename: decodeURIComponent(p.file).replace(/_/g, ' ').replace(/\.(png|jpe?g|svg)$/i, ''), url: `https://commons.wikimedia.org/wiki/File:${p.file}` }]),
);
export const AUTHOR_LINKS: Record<string, [string, string][]> = {
  'John Gill': [['Exposition of the Bible', 'https://www.biblestudytools.com/commentaries/gills-exposition-of-the-bible/']],
  'A. W. Tozer': [
    ['He Came Unto His Own · John 1:11', 'https://tozertalks.com/wp-content/uploads/2025/02/Tape-024a-11-8-1953-He-Came-Unto-His-Own-and-His-Own-Received-Him-Not-4.pdf'],
    ['As Many as Received Him', 'https://tozertalks.com/wp-content/uploads/2026/10/Tape-026b-11-22-1953-As-Many-as-Received-Him-John-5.pdf'],
    ['John the Baptist, a Man Sent from God', 'https://tozertalks.com/wp-content/uploads/2026/10/Tape-027b-11-29-1953-John-the-Baptist-a-Man-Sent-from-God-John-Series-6.pdf'],
    ['Come and See', 'https://tozertalks.com/wp-content/uploads/2026/07/Tape-032a-1-3-1954-Philip-Saith-Unto-Him-Come-and-See-with-WMBI-Comments-at-Head-John-Series-11.pdf'],
    ['John the Baptist’s Humble Ministry', 'https://tozertalks.com/wp-content/uploads/2026/07/Tape-043b-3-14-1954-John-The-Baptists-Humble-Ministry-John-Series-18.pdf'],
    ['Christ the Eternal Son · Publisher', 'https://moodypublishers.com/christ-the-eternal-son'],
  ],
};
