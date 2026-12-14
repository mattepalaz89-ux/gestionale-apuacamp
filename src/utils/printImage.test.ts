import { test } from 'node:test';
import assert from 'node:assert/strict';
import { printDocumentHtml } from './printImage';

test('printDocumentHtml: solo l\'immagine, A4 senza margini, titolo protetto', () => {
  const html = printDocumentHtml('data:image/jpeg;base64,AAA', 'Modulo <Anna> & "Bruno"');
  assert.match(html, /@page\{size:A4;margin:0\}/);
  assert.match(html, /<img alt="Modulo &lt;Anna&gt; &amp; &quot;Bruno&quot;" src="data:image\/jpeg;base64,AAA">/);
  assert.match(html, /<title>Modulo &lt;Anna&gt; &amp; &quot;Bruno&quot;<\/title>/);
  assert.equal((html.match(/<img/g) || []).length, 1);
});
