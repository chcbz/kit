import csv, subprocess, sys, tempfile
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
        ('unclosed input','sku,"SECRET\n123,row',None,2,'unexpected end of data; check for an unclosed quoted heading','comma'),
        ('unclosed reference','sku','sku,"SECRET',2,'template header (unexpected end of data','comma'),
        ('trailing junk','sku;"SECRET"x',None,2,'expected a separator or line ending','semicolon'),
        ('oversized','sku,SECRET'+'a'*csv.field_size_limit(),None,2,'CSV field limit exceeded','comma'),
        ('closed multiline','sku,"SECRET\n123,row"',None,0,'2 nonblank','comma'),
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

    ref.write_text('sku|price')
    for name,labels,options,status,expected in [
        ('one valid heading','sku|price|price',[],0,'1 nonblank'),
        ('wrong separator','sku|SECRET|SECRET',['--expect-columns','3'],1,'expected 3 columns, parsed 1'),
        ('pipe duplicate','sku|SECRET|SECRET',['--expect-columns','3','--separator','pipe'],1,'column 3: repeats column 2'),
        ('pipe quoted','\ufeffsku|"SECRET|USD"|price\n1|2',['--expect-columns','3','--separator','pipe','--required-from',ref],0,'All 2 required'),
        ('pipe order','price|sku',['--separator','pipe','--ordered-from',ref],1,'position 1'),
        ('multiline','"a\nb",c,d',['--expect-columns','2'],1,'expected 2 columns, parsed 3'),
        ('invalid count','SECRET',['--expect-columns','0'],2,'must be positive'),
    ]:
        src.write_text(labels)
        r=subprocess.run([sys.executable,script,src,*options],capture_output=True,text=True)
        out=r.stdout+r.stderr
        assert r.returncode==status and expected in out and 'SECRET' not in out and 'private-' not in out,(name,r,out)
        print('PASS',name)

    ref.write_text('sku,price')
    for name, labels, status, expected in [
        ('exact names', 'sku,price', 0, 'Exact template names matched'),
        ('reordered names', 'price,sku', 0, 'order ignored'),
        ('additional columns', 'SECRET,price,sku,other', 1, 'input position(s): 1, 4'),
        ('missing name', 'price', 1, 'template position(s): 1'),
        ('same width replacement', 'sku,SECRET', 1, 'template position(s): 2; unexpected heading(s) at input position(s): 2'),
        ('duplicate first', 'sku,SECRET,SECRET', 1, 'column 3: repeats column 2'),
        ('case matters', 'PRICE,sku', 1, 'template position(s): 2; unexpected heading(s) at input position(s): 1'),
    ]:
        src.write_text(labels)
        r=subprocess.run([sys.executable,script,src,'--exact-names-from',ref],capture_output=True,text=True)
        out=r.stdout+r.stderr
        assert r.returncode==status and expected in out and 'SECRET' not in out and 'private-' not in out,(name,r,out)
        print('PASS',name)

    for name, labels, template, status, expected in [
        ('ASCII overlap', 'Salinity,salinity', None, 1, 'column 2: ASCII case collision with column 1'),
        ('multiple collisions', 'Secret,x,SECRET,secret', None, 1, 'column 4: ASCII case collision with column 1'),
        ('distinct suffix', 'Salinity,salinity_raw', None, 0, 'Header OK'),
        ('significant space', 'sku,SKU ', None, 0, 'Header OK'),
        ('non-ASCII preserved', 'ä,Ä', None, 0, 'Header OK'),
        ('quoted newline', '"Sku\nname","SKU\nNAME"', None, 1, 'ASCII case collision'),
        ('template collision', 'sku', 'sku,SKU', 1, 'Template header rejected: column 2: ASCII'),
        ('exact template still enforced', 'sku', 'SKU', 1, 'missing required heading'),
        ('exact duplicate precedence', 'sku,sku', None, 1, 'repeats column 1'),
    ]:
        src.write_text(labels, encoding='utf-8')
        cmd=[sys.executable,script,src,'--reject-ascii-case-collisions']
        if template:
            ref.write_text(template, encoding='utf-8')
            cmd.extend(['--required-from',ref])
        r=subprocess.run(cmd,capture_output=True,text=True)
        out=r.stdout+r.stderr
        assert r.returncode==status and expected in out and 'secret' not in out.lower() and 'private-' not in out,(name,r,out)
        print('PASS',name)
    src.write_text('Salinity,salinity')
    assert subprocess.run([sys.executable,script,src],capture_output=True).returncode==0
    print('PASS case-sensitive default')
