# Bigscreen v2 — Samsung production icon assets

Upload these three files in Samsung TV Seller Office > Applications > App Images:

| File | Role | Format | Bytes |
| --- | --- | --- | --- |
| bigscreen-v2-logo-1920x1080.png | Foreground logo | 1920 × 1080, 32-bit RGBA PNG | 164033 |
| bigscreen-v2-background-1920x1080.png | Background | 1920 × 1080, 24-bit RGB PNG | 8310 |
| bigscreen-v2-icon-512x423.png | Additional icon | 512 × 423, 24-bit RGB PNG | 90594 |

All files are 72 DPI and below 300,000 bytes. The foreground has actual transparent alpha, including inside the screen frame. The emblem is centered with generous margins: 800 px wide on the 1920 px canvas, within the central square; 400 px wide on the 512 px canvas. No artwork is stretched.

Requirements checked on 2026-10-22:
https://developer.samsung.com/smarttv/design/app-icons-and-screenshots.html

The transparent source was extracted using the built-in image_gen tool. Prompt: Remove the navy background, including inside the frame and between the frame and triangle; preserve the silver emblem geometry, proportions, highlights, and colors; output real transparent alpha with no redesign or added elements. Original v2 artwork remains preserved in the parent directory.

Exports use Sharp for layout, resizing, and PNG encoding. Foreground RGB values were reduced to 6-bit precision to reduce file size while keeping continuous alpha and truecolor RGBA encoding. validation.json records the final export properties. preview.png shows the two large layers composited together and is not an upload asset.

These files are prepared for submission; Samsung Seller Office acceptance and device rendering have not been tested.
