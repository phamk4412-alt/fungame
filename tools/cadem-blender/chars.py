"""Tham số từng nhân vật Đèn Khuya (cùng id với STYLE trong public/cadem/actors.js)."""

CHARS = {
    # Hải — người cha đơn thân, nợ nần, mệt mỏi: áo khoác xanh xám, râu lún phún, quầng mắt
    'hai': dict(h=1.74, sleeve=1.0, outfit='jacket', hair='short', skin=(0.80, 0.60, 0.45), hairCol=(0.03, 0.028, 0.026),
                shirt=(0.20, 0.27, 0.36), inner=(0.38, 0.38, 0.36), pantsCol=(0.12, 0.13, 0.15), shoe=(0.08, 0.07, 0.07),
                stubble=0.8, tired=1.0, age=0.35, iris=(0.16, 0.09, 0.05),
                face=dict(brow=1.1, jaw=1.05, nose=1.05, cheek=0.9, bags=1.0)),
    # Vy — đồng phục tiệm (áo xanh lá, tạp dề trắng, bảng tên vàng), tóc đuôi ngựa
    'vy': dict(h=1.58, female=True, thin=0.92, sleeve=0.32, outfit='uniform', hair='pony', skin=(0.90, 0.72, 0.58), hairCol=(0.03, 0.022, 0.024),
               shirt=(0.15, 0.45, 0.31), pantsCol=(0.11, 0.12, 0.14), shoe=(0.85, 0.85, 0.83), lipsCol=(0.72, 0.34, 0.36), iris=(0.2, 0.11, 0.06),
               head=0.93, bust=0.8, face=dict(brow=0.5, jaw=1.2, nose=0.8, cheek=1.0, lips=1.15, chin=0.8, bags=0.2)),
    # chú Bảy — chủ tiệm: hói, tóc bạc hai bên, kính, áo sơ mi ca rô, bụng phệ, dép
    'bay': dict(h=1.62, sleeve=0.3, outfit='plaid', hair='bald', glasses=True, belly=1.22, skin=(0.76, 0.56, 0.42), hairCol=(0.82, 0.80, 0.76),
                shirt=(0.42, 0.29, 0.2), pantsCol=(0.23, 0.2, 0.17), shoe=(0.25, 0.17, 0.12), age=1.0, iris=(0.12, 0.08, 0.05),
                wide=1.04, face=dict(brow=0.9, jaw=1.15, nose=1.15, cheek=0.8, chin=1.1, bags=1.4)),
    # Khoa — nhân viên ca đêm năm ngoái: đồng phục như Vy, da tái
    'khoa': dict(h=1.76, sleeve=0.32, outfit='uniform', hair='short', skin=(0.70, 0.70, 0.66), hairCol=(0.03, 0.03, 0.03),
                 shirt=(0.15, 0.40, 0.29), pantsCol=(0.11, 0.12, 0.14), shoe=(0.2, 0.2, 0.2), pale=True, iris=(0.2, 0.2, 0.2), stubble=0.3,
                 tired=1.3, dirt=0.6, face=dict(brow=1.0, jaw=1.0, nose=1.0, cheek=1.0, bags=1.2)),
    # cô gái tóc dài — váy trắng ố, tóc đen chấm hông phủ kín mặt, tay chân dài, ngón tay dài
    'wom': dict(h=1.72, female=True, hairGap=(0.012, 0.072), thin=0.8, limb=1.1, sleeve=0.12, outfit='gown', hair='curtain', shoes=False, pants=0,
                skin=(0.62, 0.65, 0.60), hairCol=(0.012, 0.012, 0.014), shirt=(0.80, 0.78, 0.71), iris=(0.3, 0.3, 0.28),
                ghost=True, hollow=True, finger=1.7, fingerW=0.8, head=0.93, bust=0.5, neck=1.5, dirt=1.0, blood=1.0,
                face=dict(brow=0.4, jaw=1.3, nose=0.85, cheek=1.1, lips=0.8, bags=1.5)),
    # thứ bò trên trần — gầy trơ xương, tay chân rất dài, miệng toác tới mang tai
    'crawler': dict(h=1.9, thin=0.62, limb=1.3, sleeve=0, outfit='rags', hair='strands', shoes=False, pants=0,
                    skin=(0.55, 0.57, 0.52), hairCol=(0.02, 0.02, 0.02), shirt=(0.36, 0.34, 0.3), iris=(0.85, 0.8, 0.55),
                    ghost=True, glow=(1.0, 0.86, 0.45), ribs=1.0, finger=2.0, fingerW=0.7, armW=0.7, legW=0.7, neck=1.6, neckW=0.75,
                    grin=True, dirt=1.0, head=1.0, tex=1536, face=dict(brow=1.4, jaw=0.8, nose=0.6, cheek=1.5, lips=0.4, bags=2.0)),
    # bóng đen mắt đỏ đứng ngoài kính
    'shade': dict(h=1.8, thin=0.78, limb=1.15, sleeve=0, outfit='shade', hair='none', shoes=False, pants=0,
                  skin=(0.012, 0.012, 0.014), hairCol=(0, 0, 0), shirt=(0.01, 0.01, 0.01), iris=(1, 0.1, 0.05),
                  ghost=True, glow=(1.0, 0.16, 0.08), finger=1.4, tex=1024, decimate=0.35, neck=1.3, face=dict(brow=1.5, nose=0.3, lips=0.2, cheek=1.2)),
    # người áo mưa — cao lêu nghêu, mũ trùm, mặt tối, mắt trắng
    'man': dict(h=1.92, thin=0.86, limb=1.25, sleeve=1.0, outfit='raincoat', hair='hood', shoes=True,
                skin=(0.16, 0.16, 0.16), hairCol=(0.02, 0.02, 0.02), shirt=(0.30, 0.29, 0.17), pantsCol=(0.22, 0.2, 0.09), shoe=(0.05, 0.05, 0.05),
                iris=(1, 1, 1), ghost=True, glow=(0.95, 0.97, 1.0), tex=1536, finger=1.3, face=dict(brow=1.3, nose=0.8, lips=0.6)),
}
