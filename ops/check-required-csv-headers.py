import subprocess, sys, tempfile
from pathlib import Path
with tempfile.TemporaryDirectory() as directory:
    path=Path(directory)
    src=path/'private-input.csv'
    ref=path/'private-template.csv'
    for name,labels,template,status,fragment,sep in [
        ('legacy','sku,price',None,0,'2 nonblank','comma'),
        ('reorder','price,optional,sku\n1,x,y','sku,price',0,'All 2 required','comma'),
        ('optional repeat','sku,price,SECRET,SECRET','price,sku',1,'column 4: repeats column 3','comma'),
        ('required repeat','sku,sku','sku',1,'column 2: repeats column 1','comma'),
        ('missing','sku,PRICE','SECRET,sku,price',1,'position(s): 1, 3','comma'),
        ('invalid reference','sku','SECRET,SECRET',1,'Template header rejected','comma'),
        ('BOM and multiline','\ufeff"price\nlist"\tsku','sku\t"price\nlist"',0,'All 2 required','tab'),
        ('blank','sku','sku;',1,'column 2: blank','semicolon'),
        ('malformed','sku','"SECRET',2,'Cannot read the template header','comma'),
        ('unknown template','sku',False,2,'FileNotFoundError','comma'),
    ]:
        src.write_text(labels)
        args=[sys.executable,str(Path(__file__).resolve().parents[1] / "public/collections/commerce/csv-exact-header-guard.py"),str(src),'--separator',sep]
        if template is not None:
            if template: ref.write_text(template)
            else: ref.unlink(missing_ok=True)
            args+=['--required-from',str(ref)]
        r=subprocess.run(args,capture_output=True,text=True)
        out=r.stdout+r.stderr
        assert r.returncode==status and fragment in out and 'SECRET' not in out and 'private-' not in out,(name,r,out)
        print('PASS',name)
