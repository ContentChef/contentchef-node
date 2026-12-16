import {
    createUrl,
    imageUrl,
    IMedia,
    rawFileUrl,
    ResourceType,
    videoUrl,
} from '..';
import {
    buildCloudflareUrl,
    DEFAULT_CLOUDFLARE_BASE_URL,
    toCloudflareOptions,
} from '../cloudflare';

const cloudinaryMedia = (
    publicId = 'test-public-id',
    resourceType = 'image',
): IMedia => ({
    publicId,
    provider: 'cloudinary',
    metadata: { provider: 'cloudinary', resourceType },
});

const cloudflareMedia = (
    publicId = 'space/img/logo.png',
    resourceType = 'image',
): IMedia => ({
    publicId,
    provider: 'cloudflare',
    metadata: { provider: 'cloudflare', resourceType },
});

describe('createUrl provider detection', () => {
    it('treats media without a provider as cloudinary (legacy)', () => {
        const url = createUrl({ publicId: 'legacy-id' });
        expect(url).toContain('res.cloudinary.com');
        expect(url).toContain('/image/');
    });

    it('reads the provider from metadata when the top-level field is absent', () => {
        const url = createUrl({ publicId: 'space/img/x.png', metadata: { provider: 'cloudflare' } });
        expect(url).toContain('media.contentchef.io');
    });

    it('lets the top-level provider win over metadata', () => {
        const url = createUrl({
            publicId: 'space/img/x.png',
            provider: 'cloudflare',
            metadata: { provider: 'cloudinary' },
        });
        expect(url).toContain('media.contentchef.io');
    });
});

describe('createUrl (cloudinary)', () => {
    it('builds a secure url with https as protocol', () => {
        const resource = createUrl(cloudinaryMedia());
        const groups = resource.match(/^((http[s]?|ftp):\/)?\/?([^:/\s]+)((\/\w+)*\/)([\w\-.]+[^#?\s]+)(.*)?(#[\w-]+)?$/);
        expect(groups[2]).toEqual('https');
    });

    it('honours a provided cloud_name', () => {
        expect(createUrl(cloudinaryMedia(), { cloud_name: 'amazingCloudName' })).toContain('amazingCloudName');
    });

    it('infers image/video/raw from metadata', () => {
        expect(createUrl(cloudinaryMedia('id', 'image'))).toContain('/image/');
        expect(createUrl(cloudinaryMedia('id', 'video'))).toContain('/video/');
        expect(createUrl(cloudinaryMedia('id', 'raw'))).toContain('/raw/');
    });

    it('defaults to image when metadata has no resource type', () => {
        expect(createUrl({ publicId: 'id' })).toContain('/image/');
    });

    it('lets the explicit resourceType argument override metadata', () => {
        expect(createUrl(cloudinaryMedia('id', 'image'), {}, ResourceType.video)).toContain('/video/');
    });
});

describe('createUrl (cloudflare)', () => {
    it('builds a /img/ url for images off the default base', () => {
        const url = createUrl(cloudflareMedia('space/img/logo.png'), {
            resize: { width: 100, height: 200, type: 'fill' },
        });
        expect(url).toBe(
            `${DEFAULT_CLOUDFLARE_BASE_URL}/img/width=100,height=200,fit=cover,format=auto/space/img/logo.png`,
        );
    });

    it('serves images in an automatic format even without options', () => {
        expect(createUrl(cloudflareMedia('space/img/logo.png'))).toBe(
            `${DEFAULT_CLOUDFLARE_BASE_URL}/img/format=auto/space/img/logo.png`,
        );
    });

    it('builds the same url whether format auto is explicit or defaulted', () => {
        const media = cloudflareMedia('a/b.png');
        expect(createUrl(media, { resize: { width: 750 }, quality: 80 })).toBe(
            createUrl(media, { resize: { width: 750 }, quality: 80, format: 'auto' }),
        );
    });

    it('serves video as plain delivery (transformations ignored)', () => {
        const url = createUrl(cloudflareMedia('space/video/clip.mp4', 'video'), { resize: { width: 100 } });
        expect(url).toBe(`${DEFAULT_CLOUDFLARE_BASE_URL}/space/video/clip.mp4`);
        expect(url).not.toContain('cdn-cgi');
        expect(url).not.toContain('/img/');
    });

    it('serves raw files as plain delivery', () => {
        expect(createUrl(cloudflareMedia('space/raw/doc.pdf', 'raw'))).toBe(
            `${DEFAULT_CLOUDFLARE_BASE_URL}/space/raw/doc.pdf`,
        );
    });

    it('honours a baseUrl override and strips redundant slashes', () => {
        const url = createUrl(cloudflareMedia('/space/img/logo.png'), {
            baseUrl: 'https://cdn.example.com/',
            resize: { width: 50 },
        });
        expect(url).toBe('https://cdn.example.com/img/width=50,format=auto/space/img/logo.png');
    });

    it('does not leak baseUrl or cloud_name into cloudflare params', () => {
        const url = createUrl(cloudflareMedia('a/b.png'), {
            baseUrl: 'https://cdn.example.com',
            cloud_name: 'x',
            resize: { width: 50 },
        });
        expect(url).toBe('https://cdn.example.com/img/width=50,format=auto/a/b.png');
    });
});

describe('per-type helpers force the resource type', () => {
    it('imageUrl / videoUrl / rawFileUrl override the inferred type', () => {
        expect(imageUrl(cloudinaryMedia('id', 'video'))).toContain('/image/');
        expect(videoUrl(cloudinaryMedia('id', 'image'))).toContain('/video/');
        expect(rawFileUrl(cloudinaryMedia('id', 'image'))).toContain('/raw/');
    });

    it('imageUrl maps a cloudflare image', () => {
        expect(imageUrl(cloudflareMedia('a/b.png'), { resize: { width: 10 } })).toBe(
            `${DEFAULT_CLOUDFLARE_BASE_URL}/img/width=10,format=auto/a/b.png`,
        );
    });

    it('videoUrl serves a cloudflare video as plain delivery', () => {
        expect(videoUrl(cloudflareMedia('a/clip.mp4'))).toBe(`${DEFAULT_CLOUDFLARE_BASE_URL}/a/clip.mp4`);
    });

    it('rawFileUrl serves a cloudflare raw file as plain delivery', () => {
        expect(rawFileUrl(cloudflareMedia('a/doc.pdf'))).toBe(`${DEFAULT_CLOUDFLARE_BASE_URL}/a/doc.pdf`);
    });
});

describe('toCloudflareOptions mapping', () => {
    it('maps resize dimensions and fit', () => {
        expect(toCloudflareOptions({ resize: { width: 10, height: 20, type: 'fit' } }))
            .toEqual(['width=10', 'height=20', 'fit=contain', 'format=auto']);
    });

    it('derives the missing side from aspectRatio, as Cloudinary does', () => {
        expect(toCloudflareOptions({ resize: { width: 300, aspectRatio: '1:2', type: 'fill' } }))
            .toEqual(['width=300', 'height=600', 'fit=cover', 'format=auto']);
        expect(toCloudflareOptions({ resize: { height: 300, aspectRatio: '1:2' } }))
            .toEqual(['width=150', 'height=300', 'format=auto']);
        expect(toCloudflareOptions({ resize: { width: 300, aspectRatio: '16:9' } }))
            .toEqual(['width=300', 'height=169', 'format=auto']);
        expect(toCloudflareOptions({ resize: { width: 300, aspectRatio: '1.5' } }))
            .toEqual(['width=300', 'height=200', 'format=auto']);
    });

    it('ignores aspectRatio when both sides are set, no side is set, or it is invalid', () => {
        expect(toCloudflareOptions({ resize: { width: 300, height: 300, aspectRatio: '1:2' } }))
            .toEqual(['width=300', 'height=300', 'format=auto']);
        expect(toCloudflareOptions({ resize: { aspectRatio: '1:2' } })).toEqual(['format=auto']);
        expect(toCloudflareOptions({ resize: { width: 300, aspectRatio: 'wide' } })).toEqual(['width=300', 'format=auto']);
        expect(toCloudflareOptions({ resize: { width: 300, aspectRatio: '1:0' } })).toEqual(['width=300', 'format=auto']);
    });

    it('maps compass gravity to sides and corners', () => {
        expect(toCloudflareOptions({ gravity: 'north' as any })).toEqual(['gravity=top', 'format=auto']);
        expect(toCloudflareOptions({ gravity: 'south_east' as any })).toEqual(['gravity=1x1', 'format=auto']);
        expect(toCloudflareOptions({ gravity: 'auto' as any })).toEqual(['gravity=auto', 'format=auto']);
    });

    it('maps format, falling back to fetchFormat, and normalises jpg', () => {
        expect(toCloudflareOptions({ format: 'png' })).toEqual(['format=png']);
        expect(toCloudflareOptions({ fetchFormat: 'jpg' })).toEqual(['format=jpeg']);
    });

    it('defaults to format auto when no format, or an unmappable one, is given', () => {
        expect(toCloudflareOptions()).toEqual(['format=auto']);
        expect(toCloudflareOptions({ format: 'bmp' })).toEqual(['format=auto']);
    });

    it('passes numeric quality through and drops auto quality', () => {
        expect(toCloudflareOptions({ quality: 75 })).toEqual(['format=auto', 'quality=75']);
        expect(toCloudflareOptions({ quality: 'auto' })).toEqual(['format=auto']);
    });

    it('only allows cloudflare-supported rotations', () => {
        expect(toCloudflareOptions({ rotate: 90 })).toEqual(['format=auto', 'rotate=90']);
        expect(toCloudflareOptions({ rotate: 45 })).toEqual(['format=auto']);
    });

    it('escapes the hash in a hex background', () => {
        expect(toCloudflareOptions({ background: '#ff0000' })).toEqual(['format=auto', 'background=%23ff0000']);
    });

    it('maps common effects with approximate scaling', () => {
        expect(toCloudflareOptions({ effect: { name: 'brightness', value: 50 } }))
            .toEqual(['format=auto', 'brightness=1.5']);
        expect(toCloudflareOptions({ effect: { name: 'grayscale' } })).toEqual(['format=auto', 'saturation=0']);
        expect(toCloudflareOptions({ effect: { name: 'sepia', value: 80 } })).toEqual(['format=auto']);
    });
});

describe('buildCloudflareUrl', () => {
    it('joins multiple options with commas', () => {
        const url = buildCloudflareUrl('a/b.png', { resize: { width: 100 }, format: 'auto', quality: 80 });
        expect(url).toBe(`${DEFAULT_CLOUDFLARE_BASE_URL}/img/width=100,format=auto,quality=80/a/b.png`);
    });

    it('returns a plain delivery url when no options are given', () => {
        expect(buildCloudflareUrl('space/raw/doc.pdf')).toBe(`${DEFAULT_CLOUDFLARE_BASE_URL}/space/raw/doc.pdf`);
    });

    it('encodes each publicId segment as Cloudinary does, keeping the slashes', () => {
        const publicId = 'space/my folder/a b#?%è.png';
        const encoded = 'space/my%20folder/a%20b%23%3F%25%C3%A8.png';
        expect(buildCloudflareUrl(publicId)).toBe(`${DEFAULT_CLOUDFLARE_BASE_URL}/${encoded}`);
        expect(buildCloudflareUrl(publicId, { resize: { width: 100 } })).toBe(
            `${DEFAULT_CLOUDFLARE_BASE_URL}/img/width=100,format=auto/${encoded}`,
        );
        expect(createUrl(cloudinaryMedia(publicId))).toContain(`/${encoded}`);
    });
});
