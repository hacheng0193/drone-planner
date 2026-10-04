// @vitest-environment jsdom
import { expect, it } from 'vitest';
import { shotSheetHtml } from '../../src/export/shotsheet';
import { createProject, newShot } from '../../src/state/project';
it('prints ordered parameters and local time, escapes names and rejects unsafe image URLs',()=> {
 const p=createProject();p.name='<script>alert(1)</script>';
 p.shots=[newShot({lat:25,lon:121,height:100,heading:90,pitch:-20,time:'2026-10-04T08:00:00Z',profileId:'mini4pro',lensIndex:0,aspect:'16:9'},null,'https://tracker.test/image')];
 const html=shotSheetHtml(p); const doc=new DOMParser().parseFromString(html,'text/html');
 expect(doc.querySelector('script')).toBeNull();expect(doc.querySelector('h1')!.textContent).toBe(p.name);
 expect(doc.querySelectorAll('article')).toHaveLength(1);expect(doc.querySelector('img')).toBeNull();
 expect(doc.body.textContent).toContain('16:00');expect(doc.body.textContent).toContain('Asia/Taipei');
 expect(doc.body.textContent).toContain('100');expect(doc.body.textContent).toContain('未知');
});
