import { describe, expect, it } from "vitest";
import {
  MAX_IMAGE_UPLOAD_MB,
  imageFileError,
  removedImageUrls,
  storagePathFromUrl,
} from "./image-upload";

const MB = 1024 * 1024;
const base = "https://abc.supabase.co/storage/v1/object/public/images";

describe("imageFileError", () => {
  it("accepts an image within the size limit", () => {
    expect(
      imageFileError({ name: "shirt.png", type: "image/png", size: 2 * MB }),
    ).toBeNull();
  });

  it("accepts an image exactly at the size limit", () => {
    expect(
      imageFileError({
        name: "shirt.jpg",
        type: "image/jpeg",
        size: MAX_IMAGE_UPLOAD_MB * MB,
      }),
    ).toBeNull();
  });

  it("rejects a non-image file and names it", () => {
    expect(
      imageFileError({ name: "menu.pdf", type: "application/pdf", size: 1000 }),
    ).toBe(
      '"menu.pdf" is not an image. Upload an image file such as a JPG or PNG.',
    );
  });

  it("rejects a file with no reported type", () => {
    expect(imageFileError({ name: "mystery", type: "", size: 1000 })).toMatch(
      /is not an image/,
    );
  });

  it("rejects an image over the size limit and states the limit", () => {
    expect(
      imageFileError({ name: "huge.png", type: "image/png", size: 14.25 * MB }),
    ).toBe(
      `"huge.png" is too large (14.3 MB). Images must be ${MAX_IMAGE_UPLOAD_MB} MB or smaller.`,
    );
  });
});

describe("storagePathFromUrl", () => {
  it("returns the path inside the bucket", () => {
    expect(storagePathFromUrl(`${base}/items/1700_shirt.png`, "images")).toBe(
      "items/1700_shirt.png",
    );
  });

  it("drops a query string", () => {
    expect(storagePathFromUrl(`${base}/items/a.png?v=2`, "images")).toBe(
      "items/a.png",
    );
  });

  it("returns null for a URL outside the bucket", () => {
    expect(
      storagePathFromUrl("https://example.com/items/a.png", "images"),
    ).toBeNull();
    expect(storagePathFromUrl(`${base}/items/a.png`, "avatars")).toBeNull();
  });

  it("returns null when there is no file path", () => {
    expect(storagePathFromUrl(`${base}/`, "images")).toBeNull();
  });
});

describe("removedImageUrls", () => {
  it("returns the old URL when an image is replaced", () => {
    expect(removedImageUrls(["old"], ["new"])).toEqual(["old"]);
  });

  it("returns the old URL when an image is removed", () => {
    expect(removedImageUrls(["old"], [undefined])).toEqual(["old"]);
    expect(removedImageUrls(["old"], [null])).toEqual(["old"]);
  });

  it("returns nothing when the image is unchanged or was never set", () => {
    expect(removedImageUrls(["same"], ["same"])).toEqual([]);
    expect(removedImageUrls([null], ["new"])).toEqual([]);
    expect(removedImageUrls([undefined], [undefined])).toEqual([]);
  });

  it("keeps URLs still in use and reports each removed URL once", () => {
    expect(removedImageUrls(["a", "b", "b", "c"], ["c", "d"])).toEqual([
      "a",
      "b",
    ]);
  });
});
