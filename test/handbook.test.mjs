import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {test} from "node:test";
import german from "../public/handbuch/help-content-de.mjs";
import english from "../public/handbuch/help-content-en.mjs";
import {bilingual,pictures as between} from "../public/handbuch/help-pictures.mjs";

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

test("Bilder zwischen den Abschnitten: Platz, Beschriftung und Datei in beiden Sprachen",async()=>{
  const files = [...bilingual];
  for (const [id,places] of Object.entries(between)) {
    for (const edition of [german,english]) {
      const chapter = edition.chapters.find(item=>item.id===id);
      for (const index of Object.keys(places)) assert.ok(chapter.sections[index],`${id} ${index}`);
    }
    for (const list of Object.values(places)) for (const [file,size,de,en] of list) {
      assert.match(file,/^[a-z0-9-]+$/);
      assert.ok(["small","wide"].includes(size) && de && en && de !== en,file);
      files.push(file);
    }
  }
  assert.ok(files.length >= 30);
  for (const file of files) for (const name of [file,`${file}-en`]) {
    const data = await readFile(new URL(`../public/handbuch/help-media/${name}.webp`,import.meta.url));
    assert.equal(data.toString("ascii",8,12),"WEBP",name);
  }
  for (const chapter of german.chapters) assert.equal(english.chapters.find(({id})=>id===chapter.id).sections.length,chapter.sections.length,chapter.id);
});
