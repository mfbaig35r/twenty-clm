# Site

A single static page introducing the extension to legal ops teams new to Twenty. No build step: open
`index.html`, or serve the folder with any static host.

Screens and the walkthrough come from the test instance (:2021), never from dev, with the workspace renamed
"Legal", the seeded user renamed, and the dark theme on. To retake them:

    node infra/site-capture.mjs <contractId> --video
    # then crop and convert to assets/img/*.webp (cwebp) and encode assets/walkthrough.mp4 (ffmpeg)

The demo data is public contracts filed with the SEC. The page says so, and says the project is independent
of Twenty.
