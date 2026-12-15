"""Check the output directory from check-edition-sheets.cjs with pypdf."""
import sys
from pathlib import Path
from pypdf import PdfReader
for name,total,start,count,box in [
 ('demo',50,8,4,(595.276,841.89)),('two',66,3,19,(595.276,841.89)),
 ('max',1000000,999801,200,(612,792)),('last',66,66,1,(612,792))]:
    pages=PdfReader(Path(sys.argv[1])/(name+'.pdf'),strict=True).pages
    assert len(pages)==(count+17)//18
    for i,page in enumerate(pages):
        assert (float(page.mediabox.width),float(page.mediabox.height))==box
        text=page.extract_text()
        numbers=[line.strip() for line in text.splitlines() if line.strip() and line.strip()[0].isdigit()]
        assert numbers==[f'{n} / {total}' for n in range(start+i*18,min(start+count,start+i*18+18))],numbers
        assert text.count('NOT FOR ISSUE')==(len(numbers) if name=='demo' else 0)
        assert text.count('Work:')==len(numbers)
    print(name,len(pages),'pages',count,'slips')
