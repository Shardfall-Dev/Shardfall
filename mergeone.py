import re,sys
p='README.md'
s=open(p,encoding='utf-8').read()
pat=re.compile(r'<<<<<<< [^\n]*\n(.*?)=======\n(.*?)>>>>>>> [^\n]*\n', re.S)
s=pat.sub(lambda m: m.group(2)+m.group(1), s)
open(p,'w',encoding='utf-8').write(s)
