# Personal Website

## Installation

Go into directory and run: `npm install`

## Deployment

To run the site locally: `npm start`, then open http://localhost:8000. For the human check, also run `npm run dev` in `worker` (first time: `npm install` there too).

To publish the site: `npm run deploy`

To publish the human check: `npm run deploy` in `worker`

## Edit projects
Edit `src/projects.json`. Order is newest first, and the first project is shown large.
```json
{
    "id": "project1",
    "title": "",
    "description": "",
    "image": "",
    "link": "",
    "date": ""
}
```
Put the thumbnail (GIF, PNG, JPG or WebP) in `src/assets/images` and set `image` to its file name. Thumbnails are cropped to fill the card; add `"fit": true` to show the whole image instead.

## Add gallery photos
1. Drop the original photos into `src/assets/photosrc`.
2. Run `npm run photos` to generate web-sized WebP copies and the manifest in `public/gallery`.

## Edit blog posts
Add or edit a `.md` file in `src/assets/blogcontent`. Start it with:
```
---
title: url-of-the-post
user_title: Title readers see
published: June 22, 2024
updated: null
tags: project
---
```
Add `draft: true` to see a post with `npm start` but keep it off the published site.

Headings (`##`, `###`, and so on) become the contents list beside the post automatically.

Beyond normal Markdown, posts support:
- Image with caption: `![alt text](/blog/photo.webp "Caption")`. Put the file in `public/blog`.
- Side-by-side images: two image lines with no blank line between them.
- YouTube video: `![title](https://www.youtube.com/watch?v=ID "Caption")`
- Callout: `> [!note] Title`, then `> text` on the next line.
- Math: `$inline$`, or `$$` on its own line above and below a formula.

`src/assets/blogcontent/formatting-example.md` shows all of them.
