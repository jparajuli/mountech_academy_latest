# MounTech Academy lecture slides (slides.mountech.com.np)

Static slideshow pages for Python First Steps with AI Tools, one per module (`module-0` to `module-7`).
There is no build step: Vercel serves these files as they are.

Moving around: arrow keys or swipe, F for full screen, G for all slides. The PDF button saves a deck for offline reading.

## Putting it online
1. In Vercel, add a new project from this repository and set **Root Directory** to `slides-site`.
   Framework preset: Other. Leave build and output settings empty.
2. In the new project, add the domain `slides.mountech.com.np` and create the DNS record Vercel shows.

This folder is separate from the Academy app: the app's build and tests do not use it.
