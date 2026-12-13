# Redesign QA — 4 October 2026

The final audit specification, stage 9, defines this release. These are checks of the new implementation, not reused results from the previous design.

## Completed

- Two full visual/functional passes in Chromium, followed by visual polish and a repeated final pass.
- 40 layout combinations: RU/EN × dark/light × 320×568, 360×640, 390×844, 430×932, 768×1024, 1024×768, 1366×768, 1440×900, 1920×1080, 844×390. No horizontal overflow; Telegram CTA precedes the hero image.
- All 163 WebP variants are nonempty and decode successfully. All 51 photo previews loaded in the browser. The restored blue-motion full image loads at its original available resolution.
- Native archive starts with eight and expands 8→20→32→43; collapse and final-batch focus work. Archive-open reflow also checked at 320–430px in both languages.
- Lightbox: open, previous/next, keyboard arrows, explicit Tab/Shift+Tab loop, Escape and return to original focus. Slow/out-of-order full-image responses cannot replace the current photograph; failed full images retain preview and readable status.
- Emulated touch/DPR2: coarse/no-hover state, persistent opening hint, one tap, horizontal swipe, vertical gesture, two-finger pinch. The pinch changed viewport scale without advancing the photograph.
- Menu: open/close, anchor, Escape and resize. Fixed focus loss when changing from the open mobile menu to desktop; focus now moves to the visible Telegram link.
- RU/EN and theme persistence, exact social URLs, SVG Instagram, support dialog and clipboard confirmation (historical test).
- Reduced motion before loading and switched live, deep link, no JavaScript, missing Anime.js and missing font. Primary content and Telegram remain available.
- Automated axe WCAG-tag checks in RU/EN × both themes and an open lightbox found zero violations. Colour contrast returned a manual-review item because of layered backgrounds; this is not a claim of complete WCAG conformance. Neutral text and CTA colour pairs are opaque; the Ambient centre is kept opaque beneath text. Forced-colours focus outline was checked.
- No JavaScript errors or failed local HTTP responses in the normal flow.

## Mobile laboratory measurements

Three cold runs: 390×844, DPR2, RTT150ms, download1.6Mbps, upload750Kbps, CPU4×, local gzip server, headless Chromium with GPU disabled.

| Run | LCP | CLS | Hero encoded bytes | Critical HTML/CSS/JS/fonts bytes |
|---|---:|---:|---:|---:|
| 1 | 2372ms | 0.00175 | 114648 | 144507 |
| 2 | 2372ms | 0.00175 | 114648 | 144507 |
| 3 | 2392ms | 0.00175 | 114648 | 144507 |

Median LCP2372ms; worst2392ms. The selected hero was spiral-sm.webp. Initial lazy proximity loading included fern, reaching hands and Milky Way previews; the archive and 51 full photographs were not preloaded. Initial long tasks were153/155/113ms respectively.

These are controlled local laboratory measurements. They are not published-host or field Core Web Vitals, an INP result or an FPS guarantee. DPR3 may select a larger hero resource.

## Remaining limits

Physical iOS/Android devices, Safari, an actual screen reader, native browser zoom200/400%, full back/bfcache testing and real GPU frame traces were not performed. Reflow was tested down to320CSSpx. The optional featured sticky hold stays disabled where its natural geometry does not meet the audit's conditions; no spacer is added. Mobile uses normal flow with static Ambient and no parallax.

## Publication verification — 4 October 2026

The redesign was merged into `main` as commit `7a2751368b1b42187579c75fcaa7a44cfe0e9d82`. GitHub Pages build/deployment #11 completed successfully in 28 seconds. The public site was then opened and checked in desktop Chrome.

- New hero, pre-image Telegram CTA, Russian/English and dark/light switching work on the published host.
- Main-story lightbox loads full reaching-hands image at 1200px; the restored blue-motion photograph loads at 1616px. Next, keyboard arrow, Escape and focus return were exercised.
- Archive opens with eight photographs, expands to twenty and collapses to eight, then closes normally.
- Published Instagram/TikTok/Telegram URLs match the required values; the legacy copy action displayed its confirmation.
- The final Ambient invitation and opaque Telegram CTA were inspected visually after publication.

The 40 layout combinations, mobile emulation, accessibility and throttled performance results above are local QA. They were not all repeated on the published host. The remaining device/browser limits still apply.

## Archive regression — 13 December 2026

The current 51-photo archive loads 8 → 20 → 32 → 44 → 51. Older 43-photo measurements above refer to an earlier version of the gallery. Motion currently has eight photos, so neither pagination nor collapse should appear for that filter.

`python3 tools/test_archive.py` uses Chrome and ChromeDriver already installed on the GitHub Ubuntu runner. It checks:

- RU/EN at 320×568, 390×844, 768×1024 and 1440×900, including every batch and the incomplete final desktop row.
- Two-line desktop/tablet and three-line mobile caption reserves, with temporary one-, two- and three-line test labels and the actual archive titles.
- Existing card positions and scroll position while appending, plus mutation checks that only newly visible cards receive a changed `hidden` attribute.
- Three cycles of the Motion filter, rendering all its photos, collapse when available, closing/reopening and returning to All. The Nature filter is additionally tested because it requires a partial final batch.
- Counter/button consistency, no horizontal overflow, featured caption geometry, and preservation of a completed archive reveal with normal motion enabled.
- Browser JavaScript and CSP errors. Results are in the Archive browser QA workflow; no physical-device or Safari result is implied.
