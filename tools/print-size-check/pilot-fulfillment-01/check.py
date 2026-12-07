"""Offline acceptance checks for the fictional listing; uses exact fractions, no seller data."""
from fractions import Fraction as F
from pathlib import Path

def evaluate(w, h, width, height):
    ppi = min(F(w, width), F(h, height))
    return ppi, 1 - ((width * ppi) * (height * ppi)) / (w * h)

fixtures = [
    ('Fern.jpg',3000,4500,4,6,750,0),
    ('Fern.jpg',3000,4500,8,12,375,0),
    ('Jetty.jpg',5400,4050,16,12,F(675,2),0),
    ('Jetty.jpg',5400,4050,F(40)*100/254,F(30)*100/254,F(3429,10),0),
    ('Orbit.jpg',3000,3000,8,8,375,0),
    ('Orbit.jpg',3000,3000,10,10,300,0),
    ('Orbit.jpg',3000,3000,8,10,300,F(1,5))
]
text=Path(__file__).with_name('listing-copy.txt').read_text()
for name,w,h,x,y,target,trim in fixtures:
    assert f'{name} —' in text and f'{w} × {h} px' in text
    ppi,loss=evaluate(w,h,x,y)
    assert ppi==target and loss==trim and ppi>=300
    print(f'{name}: {float(ppi):.1f} PPI; {float(100*loss):.1f}% crop')
assert 'trim 20%' in text
