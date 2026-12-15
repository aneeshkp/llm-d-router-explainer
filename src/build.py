import pathlib
d=pathlib.Path(__file__).parent
css=(d/'ref.css').read_text()+'\n'+(d/'extra.css').read_text()
js='{\n'+'\n'.join((d/f).read_text() for f in ['data1.js','data2.js','data3.js','app1.js','app2.js','app3.js','app4.js','app5.js'])+'\n}'
assert '</script' not in js.lower()
head=(d/'head.html').read_text().replace('{{CSS}}',css)
body=(d/'body.html').read_text().replace('{{JS}}',js)
out=d.parent
(out/'index.html').write_text(head+body)
print('bytes',len(head+body))
