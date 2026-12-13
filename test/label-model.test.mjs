import assert from "node:assert/strict";
import {test} from "node:test";
import qrCode from "qrcode";
import {createCalibrationLabel, createLabelLayout, encodeCode128, inventoryLabelRows, labelSizes, labelTemplates,
  labelUsesData, normalizeLayout, renderLabel, resizeLayout} from "../public/label-model.mjs";

test("label presets and custom dimensions preserve geometry inside the actual paper area", () => {
  for (const template of Object.keys(labelTemplates)) {
    for (const [width, height] of [...labelSizes, [82.5, 28.1], [5, 5]]) {
      const layout = createLabelLayout(template, width, height);
      assert.deepEqual([layout.width,layout.height],[width,height]);
      for (const {x,y,w,h,type} of layout.objects) {
        assert.ok(x >= 0 && y >= 0 && w > 0 && h > 0);
        assert.ok(x + w <= width + 0.0001 && y + h <= height + 0.0001);
        if (type === "qr") assert.equal(w,h);
      }
    }
  }
  const layout = resizeLayout(createLabelLayout(),62,29);
  assert.equal(layout.objects[0].x, 2.48);
  assert.ok(labelUsesData(layout));
  assert.equal(labelUsesData(createLabelLayout("blank")),false);
});

test("label variables use actual inventory, linked patch, cable ends, and maintenance", () => {
  const rows = inventoryLabelRows({assets:[
    {id:"device",kind:"device",label:"M01",inventory:"LT-000001",place:"shelf",data:{name:"LED & Wash",maker:"Maker",model:"Model"}},
    {id:"shelf",kind:"location",label:"REG01",data:{name:"Regal"}},
    {id:"cable",kind:"cable",label:"DMX5-0001",data:{name:"DMX",meters:12.5}}
  ], links:[{installation:"planning",logical:"ignored",asset:"device"},{installation:"active",logical:"head",asset:"device",mode:"7ch"}],
  ports:[{id:"port-a",asset:"cable",name:"A",connector:"XLR5",gender:"male"},
    {id:"port-b",asset:"cable",name:"Club",connector:"XLR5",gender:"female"}],
  connections:[{installation:"active",cable:"cable",cable_a:"port-a",cable_b:"port-b"}],
  operations:{maintenance:[{asset:"device",performed:"2026-03-19"},{asset:"device",performed:"2025-03-18"}],
    due:[{asset:"device",next_due:"2027-03-19"}]}}
  ,[{id:"head",name:"Traverse links",start:12,universe:2}]);
  const device = rows.find(row=>row.id === "device").fields;
  assert.equal(device.dmx,"U02:012");
  assert.equal(device.logical,"Traverse links");
  assert.equal(device.location,"REG01 · Regal");
  assert.equal(device.model,"Maker Model");
  assert.equal(device.lastCheck,"19.03.2026");
  assert.equal(device.nextCheck,"19.03.2027");
  const cable = rows.find(row=>row.id === "cable").fields;
  assert.equal(cable.length,"12,5 m");
  assert.equal(cable.endA,"A · XLR5 · männlich");
  assert.equal(cable.endB,"Club · XLR5 · weiblich");
});

test("Code 128 uses start B, weighted checksum, stop, and both quiet zones", () => {
  const result = encodeCode128("AB-12");
  assert.deepEqual(result.codes,[104,33,34,13,17,18,93,106]);
  assert.deepEqual(result.bars[0],{position:10,width:2});
  assert.equal(result.units,110);
  const end = result.bars.at(-1);
  assert.equal(end.position + end.width,result.units - 10);
  assert.throws(() => encodeCode128("Übermaß"),/ASCII/);
  assert.throws(() => encodeCode128(""),/ASCII/);
});

test("inventory SVG includes label dimensions, literal escaped text, and every QR module", () => {
  const qr = qrCode.create("PGB:device:7K4M9X2F8R6D3P5N", {errorCorrectionLevel:"M"}).modules;
  const row = {fields:{label:"M01",inventory:"LT-000001",name:'LED <image src="bad"> & Wash'}};
  const label = renderLabel(createLabelLayout(),{row,qr:{size:qr.size,modules:Array.from(qr.data)}});
  assert.equal(label.widthMm,50);
  assert.equal(label.heightMm,30);
  assert.match(label.svg,/width="50mm" height="30mm" viewBox="0 0 50 30"/);
  assert.match(label.svg,/LED &lt;image src=&quot;bad&quot;&gt; &amp; Wash/);
  assert.doesNotMatch(label.svg,/<image|<script/);
  const path = /<path[^>]+d="([^"]+)"/.exec(label.svg)[1];
  const matrix = new Uint8Array(qr.size ** 2);
  for (const [,x,y,n] of path.matchAll(/M(\d+) (\d+)h(\d+)v1h-\d+z/g)) {
    const offset = (Number(y)-4) * qr.size + Number(x)-4;
    matrix.fill(1,offset,offset+Number(n));
  }
  assert.deepEqual(matrix,qr.data);
  assert.ok(label.svg.includes(`<g transform="scale(${14 / (qr.size + 8)})">`));
  assert.throws(() => renderLabel(createLabelLayout(),{row}),/QR-Code/);
});

test("layout validation excludes untrusted geometry and SVG image types and flags undersized codes", () => {
  const layout = normalizeLayout({width:25,height:15,background:'" onload="alert(1)',objects:[
    {id:"text",type:"text",text:"Farbcode",color:"#ffffff",w:10,h:5},
    {id:"logo",type:"logo",w:10,h:5},
    {id:"qr",type:"barcode",customData:true,text:"PGB-345678912345",w:3,h:3},
    {id:"invalid",type:"script"}]});
  const result = renderLabel(layout,{logo:"data:image/svg+xml;base64,abc"});
  assert.equal(layout.objects.length,3);
  assert.doesNotMatch(result.svg,/<image|<script|onload/);
  assert.ok(result.warnings.some(warning => warning.includes("Kontrast")));
  assert.ok(result.warnings.some(warning => warning.includes("Code 128")));
});

test("50 × 30 mm calibration artwork has exact 30 mm between endpoint tick centers", () => {
  const result = createCalibrationLabel();
  assert.equal(result.widthMm,50);
  assert.equal(result.heightMm,30);
  assert.match(result.svg,/<line x1="10" y1="15" x2="40" y2="15"/);
  assert.match(result.svg,/<line x1="10" y1="12.5" x2="10" y2="17.5"/);
  assert.match(result.svg,/<line x1="40" y1="12.5" x2="40" y2="17.5"/);
});
