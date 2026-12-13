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

    script=Path(__file__).resolve().parents[1]/'public/collections/commerce/csv-exact-header-guard.py'
    for name,labels,template,sep,status,fragment in [
        ('ordered pass','sku,price','sku,price','comma',0,'Exact template order matched'),
        ('reversed','price,sku','sku,price','comma',1,'position 1'),
        ('extra tail','sku,price,SECRET','sku,price','comma',1,'position 3 (input: 3 columns; template: 2'),
        ('short tail','sku','sku,price','comma',1,'position 2 (input: 1 columns; template: 2'),
        ('case','sku,PRICE','sku,price','comma',1,'position 2'),
        ('whitespace','sku; price','sku;price','semicolon',1,'position 2'),
        ('quoted BOM','\ufeff"sku\tcode"\t"price\nlist"\n1\t2','"sku\tcode"\t"price\nlist"','tab',0,'Exact template order matched'),
        ('bad ordered input','SECRET,SECRET','sku,price','comma',1,'repeats column 1'),
        ('bad ordered template','sku,price','sku,','comma',1,'Template header rejected'),
    ]:
        src.write_text(labels)
        ref.write_text(template)
        cmd=[sys.executable,str(script),str(src),'--ordered-from',str(ref),'--separator',sep]
        r=subprocess.run(cmd,capture_output=True,text=True)
        out=r.stdout+r.stderr
        assert r.returncode==status and fragment in out and 'SECRET' not in out and 'private-' not in out,(name,r,out)
        print('PASS',name)
    assert subprocess.run(cmd+['--required-from',str(ref)],capture_output=True).returncode==2
    print('PASS mutually exclusive modes')
    for option,expected in [('--required-from',0),('--ordered-from',1)]:
        r=subprocess.run([sys.executable,script,'sqlite-import-reversed-header.csv',option,'sqlite-import-target-order.csv'],
                         cwd=script.parent,capture_output=True,text=True)
        assert r.returncode==expected,(option,r)
        print('PASS public fixture',option)

    for name,raw,example,status,expected in [
        ('LF data',b'sku,price\nitem,\xff',b'sku,price',0,'Exact template order'),
        ('CR data',b'sku,price\ritem,\xff',b'sku,price',0,'Exact template order'),
        ('CRLF data',b'sku,price\r\nitem,\xff',b'sku,price',0,'Exact template order'),
        ('template data',b'sku,price',b'sku,price\nitem,\xff',0,'Exact template order'),
        ('invalid heading',b'sku,SECRET\xff\n1,2',b'sku,price',2,'header (invalid UTF-8)'),
        ('invalid continuation',b'sku,"SECRET\n\xff"\n1,2',b'sku,price',2,'header (invalid UTF-8)'),
        ('invalid template',b'sku,price',b'sku,SECRET\xff',2,'template header (invalid UTF-8)'),
        ('duplicate before bad data',b'SECRET,SECRET\nitem,\xff',b'sku,price',1,'column 2: repeats column 1'),
        ('multiline BOM first',b'\xef\xbb\xbf"sku\ncode",price\r\nitem,\xff',b'"sku\ncode",price',0,'Exact template order'),
    ]:
        src.write_bytes(raw)
        ref.write_bytes(example)
        r=subprocess.run([sys.executable,script,src,'--ordered-from',ref],capture_output=True,text=True)
        out=r.stdout+r.stderr
        assert r.returncode==status and expected in out and 'SECRET' not in out and 'private-' not in out,(name,r,out)
        print('PASS',name)
