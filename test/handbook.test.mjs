import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {test} from "node:test";
import german from "../public/handbuch/help-content-de.mjs";
import english from "../public/handbuch/help-content-en.mjs";

test("Das Handbuch verwendet dieselben Kapitel-Links und vorhandene Bilder in beiden Sprachen",async()=>{
  const ids = german.chapters.map(({id})=>id);
  assert.deepEqual(english.chapters.map(({id})=>id),ids);
  assert.equal(new Set(ids).size,ids.length);
  assert.ok(ids.includes("pruefportal"));
  const pictures = new Set();
  for (const edition of [german,english]) {
    for (const chapter of edition.chapters) {
      assert.ok(edition.groups[chapter.group]);
      assert.ok(chapter.title && chapter.summary && chapter.sections.length);
      if (!chapter.picture) continue;
      const [file,description] = chapter.picture;
      assert.match(file,/^[a-z-]+$/);
      assert.ok(description);
      pictures.add(file);
    }
  }
  for (const file of pictures) {
    const data = await readFile(new URL(`../public/handbuch/help-media/${file}.webp`,import.meta.url));
    assert.equal(data.toString("ascii",8,12),"WEBP");
  }
});
