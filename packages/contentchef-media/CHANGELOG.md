# Changelog
All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [9.1.1]
### Fixed
- Cloudflare urls percent-encode each segment of the `publicId`, as Cloudinary urls already do, so a publicId with spaces, `#`, `?` or `%` builds a valid url that works in `srcset` too

## [9.1.0]
### Changed
- Cloudflare transformation urls use `/img/<options>/<publicId>` instead of `/cdn-cgi/image/<options>/<publicId>`, so they go through ContentChef's media Worker, which handles transformations and per-space analytics; the options keep the same syntax
- A `baseUrl` override must point to a host running that Worker; untransformed media (video, raw files) is still served as `<base>/<publicId>`
- `/cdn-cgi/image/` urls built by earlier versions keep working, but they bypass the Worker and its analytics

## [9.0.1]
### Fixed
- Cloudflare images are served with `format=auto` unless a `format` is passed, matching Cloudinary's default `f_auto`, so browsers get AVIF or WebP instead of the original format
- `resize.aspectRatio` is no longer dropped for Cloudflare media: the missing `width` or `height` is derived from it, as Cloudinary does

### Changed
- `createUrl` on a Cloudflare image without options now returns a `/cdn-cgi/image/format=auto/` url instead of the plain delivery url; video and raw files are still served plain

## [9.0.0]
### Added
- Cloudflare Images support: media whose provider resolves to `cloudflare` builds URLs against `https://media.contentchef.io`, overridable per call with the `baseUrl` option
- Cloudinary transformation options are translated to their Cloudflare equivalents (resize and its type as `fit`, gravity, format, quality, dpr, rotate, background and the blur, brightness, contrast, saturation, sharpen and grayscale effects); options with no equivalent are dropped
- `IMedia` and `IMediaMetadata` type exports, and the `BaseUrlAware`, `IMediaUrlOptions`, `IMediaImageOptions`, `IMediaVideoOptions` and `IMediaFileOptions` option types

### Changed
- **BREAKING:** `createUrl`, `imageUrl`, `videoUrl` and `rawFileUrl` now take an `IMedia` object (`{ publicId, provider?, metadata? }`) instead of a `publicId` string, so the provider travels with the media as published rather than being configured at the call site
- The provider is resolved from `media.provider`, falling back to `media.metadata.provider`; anything other than `cloudflare` is served by Cloudinary as before
- `createUrl` infers the resource type from `metadata.resourceType` (defaulting to image) when the `resourceType` argument is omitted
