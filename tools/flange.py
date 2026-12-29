"""Create the original AP242 fixture. Optional, requires cadquery-ocp-novtk==8.0.1.2.0."""
import math
from pathlib import Path
import re

from OCP.BRepAlgoAPI import BRepAlgoAPI_Cut
from OCP.BRepBuilderAPI import BRepBuilderAPI_MakePolygon, BRepBuilderAPI_MakeFace
from OCP.BRepCheck import BRepCheck_Analyzer
from OCP.BRepPrimAPI import BRepPrimAPI_MakeCylinder, BRepPrimAPI_MakeRevol
from OCP.IFSelect import IFSelect_RetDone
from OCP.Interface import Interface_Static
from OCP.Quantity import Quantity_Color, Quantity_TOC_sRGB
from OCP.STEPCAFControl import STEPCAFControl_Writer
from OCP.TCollection import TCollection_ExtendedString as String
from OCP.TDataStd import TDataStd_Name
from OCP.TDocStd import TDocStd_Document
from OCP.TopLoc import TopLoc_Location
from OCP.XCAFDoc import XCAFDoc_DocumentTool, XCAFDoc_ColorGen
from OCP.gp import gp_Ax1, gp_Ax2, gp_Dir, gp_Pnt

z = gp_Dir(0, 0, 1)
doc = TDocStd_Document(String('BinXCAF'))
parts = XCAFDoc_DocumentTool.ShapeTool_s(doc.Main())
colors = XCAFDoc_DocumentTool.ColorTool_s(doc.Main())
root = parts.NewShape()
TDataStd_Name.Set_s(root, String('Flange bearing 120'))


def turned(profile):
    outline = BRepBuilderAPI_MakePolygon()
    for radius, height in profile:
        outline.Add(gp_Pnt(radius, 0, height))
    outline.Close()
    face = BRepBuilderAPI_MakeFace(outline.Wire()).Face()
    return BRepPrimAPI_MakeRevol(face, gp_Ax1(gp_Pnt(), z)).Shape()


def add(name, shape, rgb):
    assert BRepCheck_Analyzer(shape).IsValid()
    part = parts.AddShape(shape, False)
    TDataStd_Name.Set_s(part, String(name))
    shade = Quantity_Color(*(v / 255.0 for v in rgb), Quantity_TOC_sRGB)
    colors.SetColor(part, shade, XCAFDoc_ColorGen)
    occurrence = parts.AddComponent(root, part, TopLoc_Location())
    TDataStd_Name.Set_s(occurrence, String(name))


housing = turned([(24, -8), (36, -8), (37, -7), (37, 0), (59, 0), (60, 1),
                  (60, 11), (59, 12), (39, 12), (35, 16), (35, 35), (34, 36),
                  (34, 39), (33, 40), (24, 40)])
for i in range(8):
    angle = (i + 0.5) * math.pi / 4
    for height, radius in [(-2, 4.5), (7, 7.25)]:
        axis = gp_Ax2(gp_Pnt(49 * math.cos(angle), 49 * math.sin(angle), height), z)
        hole = BRepPrimAPI_MakeCylinder(axis, radius, 18).Shape()
        housing = BRepAlgoAPI_Cut(housing, hole).Shape()
add('Housing', housing, (59, 108, 176))
add('Sleeve', turned([(17, -8), (23.5, -8), (24, -7.5), (24, 40), (30, 40),
                      (30, 43), (29, 44), (17, 44), (16, 43), (16, -7)]), (211, 142, 62))
add('Retaining ring', turned([(34, 36), (35.6, 36), (36, 36.4), (36, 38.4),
                              (35.6, 38.8), (34, 38.8)]), (161, 174, 191))
parts.UpdateAssemblies()
writer = STEPCAFControl_Writer()
assert Interface_Static.SetCVal_s('write.step.schema', 'AP242DIS')
assert writer.Transfer(doc)
target = Path(__file__).resolve().parents[1] / 'examples' / 'flange.step'
target.parent.mkdir(exist_ok=True)
assert writer.Write(str(target)) == IFSelect_RetDone
text = target.read_text(encoding='ascii')
text = re.sub(r"\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d", "2026-12-28T00:00:00", text)
target.write_text(text, encoding='ascii', newline='\n')
