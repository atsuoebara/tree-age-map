// Rings Journey: offline, approximate geography, not an actual GPS trace.
// Natural Earth (public-domain): https://www.naturalearthdata.com/about/terms-of-use/
// Sources (Git blob SHA; nvkelso/natural-earth-vector/geojson/):
// ne_10m_populated_places_simple.geojson 4da9c6b27b5cd41d7c930ea9cd0c1f84548b65fb
// ne_50m_populated_places.geojson f692f6a1311569612a2d3fbb3554e97ec0bfe64c (localized names)
// ne_50m_geography_marine_polys.geojson 530f9f9e07f0a9015e2075a8d0db480dc44a22b3
// ne_50m_land.geojson c412c52b5286ba727dcb7047ecd6080bcbeb8298
// ne_50m_geography_regions_polys.geojson 07a8373a60251b05333faec2a79c2bac5e2045cf
// Great-circle interpolation by fixed route leg metres: first 250 km, then 500 km multiples.
// Point-in-polygon land first, then marine/region polygons (higher scale rank first).
// Cities are reference points within 100 km, never a detour or a claimed visit.
// Some Japanese city labels are transliterations or original-name fallbacks.
// Equator/180-degree meridian notes are computed proximity labels, not exact crossings.
// Ocean subdivisions use latitude; dual sea naming does not assert a territorial position.
export const GEO_CHECKPOINTS=Object.freeze([
{"from":"JP","to":"KR","atM":250000,"lat":36.20055,"lon":136.94988,"kind":"city","ja":"金沢","en":"Kanazawa","nearKm":49,"sourceId":1159147157,"nearJa":"金沢","nearEn":"Kanazawa","nearRef":1159147157,"extraJa":null,"extraEn":null},
{"from":"JP","to":"KR","atM":500000,"lat":36.66346,"lon":134.21519,"kind":"sea","ja":"日本海（東海）","en":"Sea of Japan / East Sea","nearKm":null,"sourceId":1159115305,"nearJa":null,"nearEn":null,"nearRef":null,"extraJa":null,"extraEn":null},
{"from":"JP","to":"KR","atM":1000000,"lat":37.39797,"lon":128.65731,"kind":"city","ja":"江陵","en":"Gangneung","nearKm":45,"sourceId":1159137917,"nearJa":"江陵","nearEn":"Gangneung","nearRef":1159137917,"extraJa":null,"extraEn":null},
{"from":"KR","to":"MY","atM":250000,"lat":35.83254,"lon":125.1928,"kind":"sea","ja":"黄海","en":"Yellow Sea","nearKm":null,"sourceId":1159115999,"nearJa":null,"nearEn":null,"nearRef":null,"extraJa":null,"extraEn":null},
{"from":"KR","to":"MY","atM":500000,"lat":34.07332,"lon":123.48451,"kind":"sea","ja":"黄海","en":"Yellow Sea","nearKm":null,"sourceId":1159115999,"nearJa":null,"nearEn":null,"nearRef":null,"extraJa":null,"extraEn":null},
{"from":"KR","to":"MY","atM":1000000,"lat":30.4892,"lon":120.27137,"kind":"city","ja":"杭州市","en":"Hangzhou","nearKm":28,"sourceId":1159151387,"nearJa":"杭州市","nearEn":"Hangzhou","nearRef":1159151387,"extraJa":null,"extraEn":null},
{"from":"KR","to":"MY","atM":1500000,"lat":26.83194,"lon":117.28895,"kind":"city","ja":"邵武","en":"Shaowu","nearKm":56,"sourceId":1159139675,"nearJa":"邵武","nearEn":"Shaowu","nearRef":1159139675,"extraJa":null,"extraEn":null},
{"from":"KR","to":"MY","atM":2000000,"lat":23.11609,"lon":114.49472,"kind":"city","ja":"恵州","en":"Huizhou","nearKm":10,"sourceId":1159129795,"nearJa":"恵州","nearEn":"Huizhou","nearRef":1159129795,"extraJa":null,"extraEn":null},
{"from":"KR","to":"MY","atM":2500000,"lat":19.35372,"lon":111.85211,"kind":"sea","ja":"南シナ海","en":"South China Sea","nearKm":null,"sourceId":1159115273,"nearJa":null,"nearEn":null,"nearRef":null,"extraJa":null,"extraEn":null},
{"from":"KR","to":"MY","atM":3000000,"lat":15.55496,"lon":109.32934,"kind":"sea","ja":"南シナ海","en":"South China Sea","nearKm":70,"sourceId":1159115273,"nearJa":"クアンガイ","nearEn":"Quảng Ngãi","nearRef":1159134625,"extraJa":null,"extraEn":null},
{"from":"KR","to":"MY","atM":3500000,"lat":11.72855,"lon":106.89844,"kind":"city","ja":"Hon Quan","en":"Hon Quan","nearKm":34,"sourceId":1159134617,"nearJa":"Hon Quan","nearEn":"Hon Quan","nearRef":1159134617,"extraJa":null,"extraEn":null},
{"from":"KR","to":"MY","atM":4000000,"lat":7.88219,"lon":104.53427,"kind":"sea","ja":"南シナ海","en":"South China Sea","nearKm":null,"sourceId":1159115273,"nearJa":null,"nearEn":null,"nearRef":null,"extraJa":null,"extraEn":null},
{"from":"KR","to":"MY","atM":4500000,"lat":4.02281,"lon":102.21377,"kind":"city","ja":"クアラ・リピス","en":"Kuala Lipis","nearKm":26,"sourceId":1159117441,"nearJa":"クアラ・リピス","nearEn":"Kuala Lipis","nearRef":1159117441,"extraJa":null,"extraEn":null},
{"from":"MY","to":"TH","atM":250000,"lat":5.37402,"lon":101.44221,"kind":"city","ja":"イポー","en":"Ipoh","nearKm":96,"sourceId":1159148315,"nearJa":"イポー","nearEn":"Ipoh","nearRef":1159148315,"extraJa":null,"extraEn":null},
{"from":"MY","to":"TH","atM":500000,"lat":7.60895,"lon":101.19571,"kind":"sea","ja":"タイランド湾","en":"Gulf of Thailand","nearKm":83,"sourceId":1159116123,"nearJa":"ソンクラー","nearEn":"Songkhla","nearRef":1159147893,"extraJa":null,"extraEn":null},
{"from":"MY","to":"TH","atM":1000000,"lat":12.07834,"lon":100.69415,"kind":"sea","ja":"タイランド湾","en":"Gulf of Thailand","nearKm":92,"sourceId":1159116123,"nearJa":"ラヨーン","nearEn":"Rayong","nearRef":1159134521,"extraJa":null,"extraEn":null},
{"from":"TH","to":"RU","atM":250000,"lat":15.61618,"lon":99.19584,"kind":"city","ja":"ウタイターニー","en":"Uthai Thani","nearKm":93,"sourceId":1159134437,"nearJa":"ウタイターニー","nearEn":"Uthai Thani","nearRef":1159134437,"extraJa":null,"extraEn":null},
{"from":"TH","to":"RU","atM":500000,"lat":17.46819,"lon":97.86601,"kind":"city","ja":"パアン","en":"Pa-an","nearKm":74,"sourceId":1159121771,"nearJa":"パアン","nearEn":"Pa-an","nearRef":1159121771,"extraJa":null,"extraEn":null},
{"from":"TH","to":"RU","atM":1000000,"lat":21.14393,"lon":95.12094,"kind":"city","ja":"パコック","en":"Pakokku","nearKm":21,"sourceId":1159145983,"nearJa":"パコック","nearEn":"Pakokku","nearRef":1159145983,"extraJa":null,"extraEn":null},
{"from":"TH","to":"RU","atM":1500000,"lat":24.77318,"lon":92.23696,"kind":"city","ja":"シレット","en":"Sylhet","nearKm":39,"sourceId":1159132315,"nearJa":"シレット","nearEn":"Sylhet","nearRef":1159132315,"extraJa":null,"extraEn":null},
{"from":"TH","to":"RU","atM":2000000,"lat":28.3439,"lon":89.18058,"kind":"city","ja":"ギャンツェ","en":"Gyangze","nearKm":81,"sourceId":1159130125,"nearJa":"ギャンツェ","nearEn":"Gyangze","nearRef":1159130125,"extraJa":null,"extraEn":null},
{"from":"TH","to":"RU","atM":2500000,"lat":31.8418,"lon":85.91363,"kind":"region","ja":"チベット高原","en":"Tibetan Plateau","nearKm":null,"sourceId":1159104345,"nearJa":null,"nearEn":null,"nearRef":null,"extraJa":null,"extraEn":null},
{"from":"TH","to":"RU","atM":3000000,"lat":35.2497,"lon":82.39246,"kind":"region","ja":"チベット高原","en":"Tibetan Plateau","nearKm":null,"sourceId":1159104345,"nearJa":null,"nearEn":null,"nearRef":null,"extraJa":null,"extraEn":null},
{"from":"TH","to":"RU","atM":3500000,"lat":38.54676,"lon":78.56738,"kind":"region","ja":"タクラマカン砂漠","en":"Taklamakan","nearKm":null,"sourceId":1159103651,"nearJa":null,"nearEn":null,"nearRef":null,"extraJa":null,"extraEn":null},
{"from":"TH","to":"RU","atM":4000000,"lat":41.70759,"lon":74.38254,"kind":"region","ja":"天山山脈","en":"Tian Shan","nearKm":null,"sourceId":1159104299,"nearJa":null,"nearEn":null,"nearRef":null,"extraJa":null,"extraEn":null},
{"from":"TH","to":"RU","atM":4500000,"lat":44.70119,"lon":69.77696,"kind":"region","ja":"ベトパクダラ砂漠","en":"Betpak-Dala","nearKm":null,"sourceId":1159104243,"nearJa":null,"nearEn":null,"nearRef":null,"extraJa":null,"extraEn":null},
{"from":"TH","to":"RU","atM":5000000,"lat":47.49001,"lon":64.68739,"kind":"region","ja":"アジア","en":"Asia","nearKm":null,"sourceId":1159104597,"nearJa":null,"nearEn":null,"nearRef":null,"extraJa":null,"extraEn":null},
{"from":"TH","to":"RU","atM":5500000,"lat":50.02918,"lon":59.05434,"kind":"city","ja":"フロムタウ","en":"Khromtau","nearKm":51,"sourceId":1159147281,"nearJa":"フロムタウ","nearEn":"Khromtau","nearRef":1159147281,"extraJa":null,"extraEn":null},
{"from":"TH","to":"RU","atM":6000000,"lat":52.26651,"lon":52.83249,"kind":"city","ja":"ブズルク","en":"Buzuluk","nearKm":69,"sourceId":1159137665,"nearJa":"ブズルク","nearEn":"Buzuluk","nearRef":1159137665,"extraJa":null,"extraEn":null},
{"from":"TH","to":"RU","atM":6500000,"lat":54.14399,"lon":46.00619,"kind":"city","ja":"サランスク","en":"Saransk","nearKm":54,"sourceId":1159137403,"nearJa":"サランスク","nearEn":"Saransk","nearRef":1159137403,"extraJa":null,"extraEn":null},
{"from":"TH","to":"RU","atM":7000000,"lat":55.60145,"lon":38.60841,"kind":"city","ja":"ノギンスク","en":"Noginsk","nearKm":31,"sourceId":1159137287,"nearJa":"ノギンスク","nearEn":"Noginsk","nearRef":1159137287,"extraJa":null,"extraEn":null},
{"from":"RU","to":"DE","atM":250000,"lat":55.58166,"lon":33.6422,"kind":"city","ja":"サフォノヴォ","en":"Safonovo","nearKm":55,"sourceId":1159137173,"nearJa":"サフォノヴォ","nearEn":"Safonovo","nearRef":1159137173,"extraJa":null,"extraEn":null},
{"from":"RU","to":"DE","atM":500000,"lat":55.28033,"lon":29.71492,"kind":"city","ja":"ヴィーツェプスク","en":"Vitsyebsk","nearKm":32,"sourceId":1159149055,"nearJa":"ヴィーツェプスク","nearEn":"Vitsyebsk","nearRef":1159149055,"extraJa":null,"extraEn":null},
{"from":"RU","to":"DE","atM":1000000,"lat":54.31049,"lon":22.09423,"kind":"city","ja":"チェルニャホフスク","en":"Chernyakhovsk","nearKm":40,"sourceId":1159128521,"nearJa":"チェルニャホフスク","nearEn":"Chernyakhovsk","nearRef":1159128521,"extraJa":null,"extraEn":null},
{"from":"RU","to":"DE","atM":1500000,"lat":52.8856,"lon":14.90334,"kind":"city","ja":"シュチェチン","en":"Szczecin","nearKm":64,"sourceId":1159139055,"nearJa":"シュチェチン","nearEn":"Szczecin","nearRef":1159139055,"extraJa":null,"extraEn":null},
{"from":"DE","to":"FR","atM":250000,"lat":51.58487,"lon":10.0796,"kind":"city","ja":"ゲッティンゲン","en":"Göttingen","nearKm":13,"sourceId":1159140581,"nearJa":"ゲッティンゲン","nearEn":"Göttingen","nearRef":1159140581,"extraJa":null,"extraEn":null},
{"from":"DE","to":"FR","atM":500000,"lat":50.55969,"lon":6.89459,"kind":"city","ja":"ボン","en":"Bonn","nearKm":22,"sourceId":1159140541,"nearJa":"ボン","nearEn":"Bonn","nearRef":1159140541,"extraJa":null,"extraEn":null},
{"from":"FR","to":"GB","atM":250000,"lat":50.79085,"lon":0.57521,"kind":"sea","ja":"イギリス海峡","en":"English Channel","nearKm":53,"sourceId":1159116535,"nearJa":"ブライトン","nearEn":"Brighton","nearRef":1159135295,"extraJa":null,"extraEn":null},
{"from":"GB","to":"CA","atM":250000,"lat":52.38417,"lon":-3.48695,"kind":"city","ja":"スウォンジー","en":"Swansea","nearKm":90,"sourceId":1159127355,"nearJa":"スウォンジー","nearEn":"Swansea","nearRef":1159127355,"extraJa":null,"extraEn":null},
{"from":"GB","to":"CA","atM":500000,"lat":53.16202,"lon":-6.97433,"kind":"city","ja":"ダブリン","en":"Dublin","nearKm":52,"sourceId":1159151309,"nearJa":"ダブリン","nearEn":"Dublin","nearRef":1159151309,"extraJa":null,"extraEn":null},
{"from":"GB","to":"CA","atM":1000000,"lat":54.39527,"lon":-14.29638,"kind":"sea","ja":"北大西洋","en":"North Atlantic Ocean","nearKm":null,"sourceId":1159115057,"nearJa":null,"nearEn":null,"nearRef":null,"extraJa":null,"extraEn":null},
{"from":"GB","to":"CA","atM":1500000,"lat":55.16156,"lon":-21.98318,"kind":"sea","ja":"北大西洋","en":"North Atlantic Ocean","nearKm":null,"sourceId":1159115057,"nearJa":null,"nearEn":null,"nearRef":null,"extraJa":null,"extraEn":null},
{"from":"GB","to":"CA","atM":2000000,"lat":55.42933,"lon":-29.87129,"kind":"sea","ja":"北大西洋","en":"North Atlantic Ocean","nearKm":null,"sourceId":1159115057,"nearJa":null,"nearEn":null,"nearRef":null,"extraJa":null,"extraEn":null},
{"from":"GB","to":"CA","atM":2500000,"lat":55.18689,"lon":-37.76445,"kind":"sea","ja":"北大西洋","en":"North Atlantic Ocean","nearKm":null,"sourceId":1159115057,"nearJa":null,"nearEn":null,"nearRef":null,"extraJa":null,"extraEn":null},
{"from":"GB","to":"CA","atM":3000000,"lat":54.44484,"lon":-45.46553,"kind":"sea","ja":"北大西洋","en":"North Atlantic Ocean","nearKm":null,"sourceId":1159115057,"nearJa":null,"nearEn":null,"nearRef":null,"extraJa":null,"extraEn":null},
{"from":"GB","to":"CA","atM":3500000,"lat":53.23387,"lon":-52.80886,"kind":"sea","ja":"ラブラドル海","en":"Labrador Sea","nearKm":null,"sourceId":1159115419,"nearJa":null,"nearEn":null,"nearRef":null,"extraJa":null,"extraEn":null},
{"from":"GB","to":"CA","atM":4000000,"lat":51.59904,"lon":-59.68083,"kind":"city","ja":"サン・オーギュスタン","en":"St-Augustin","nearKm":82,"sourceId":1159131567,"nearJa":"サン・オーギュスタン","nearEn":"St-Augustin","nearRef":1159131567,"extraJa":null,"extraEn":null},
{"from":"GB","to":"CA","atM":4500000,"lat":49.59275,"lon":-66.02401,"kind":"sea","ja":"海上","en":"Sea checkpoint","nearKm":73,"sourceId":null,"nearJa":"Cap-Chat","nearEn":"Cap-Chat","nearRef":1159131529,"extraJa":null,"extraEn":null},
{"from":"GB","to":"CA","atM":5000000,"lat":47.26853,"lon":-71.82867,"kind":"city","ja":"ケベック・シティー","en":"Quebec City","nearKm":65,"sourceId":1159151065,"nearJa":"ケベック・シティー","nearEn":"Quebec City","nearRef":1159151065,"extraJa":null,"extraEn":null},
{"from":"CA","to":"US","atM":250000,"lat":43.20056,"lon":-76.18608,"kind":"city","ja":"シラキュース","en":"Syracuse","nearKm":17,"sourceId":1159149301,"nearJa":"シラキュース","nearEn":"Syracuse","nearRef":1159149301,"extraJa":null,"extraEn":null},
{"from":"CA","to":"US","atM":500000,"lat":40.97769,"lon":-76.64059,"kind":"city","ja":"ウィリアムズポート","en":"Williamsport","nearKm":42,"sourceId":1159125757,"nearJa":"ウィリアムズポート","nearEn":"Williamsport","nearRef":1159125757,"extraJa":null,"extraEn":null},
{"from":"US","to":"KY","atM":250000,"lat":36.70689,"lon":-77.62186,"kind":"city","ja":"ピーターズバーグ","en":"Petersburg","nearKm":61,"sourceId":1159125461,"nearJa":"ピーターズバーグ","nearEn":"Petersburg","nearRef":1159125461,"extraJa":null,"extraEn":null},
{"from":"US","to":"KY","atM":500000,"lat":34.50388,"lon":-78.17421,"kind":"city","ja":"ウィルミントン","en":"Wilmington","nearKm":37,"sourceId":1159149291,"nearJa":"ウィルミントン","nearEn":"Wilmington","nearRef":1159149291,"extraJa":null,"extraEn":null},
{"from":"US","to":"KY","atM":1000000,"lat":30.09109,"lon":-79.19707,"kind":"sea","ja":"北大西洋","en":"North Atlantic Ocean","nearKm":null,"sourceId":1159115057,"nearJa":null,"nearEn":null,"nearRef":null,"extraJa":null,"extraEn":null},
{"from":"US","to":"KY","atM":1500000,"lat":25.67105,"lon":-80.1323,"kind":"sea","ja":"フロリダ海峡","en":"Florida Strait","nearKm":15,"sourceId":1159116625,"nearJa":"マイアミビーチ","nearEn":"Miami Beach","nearRef":1159124765,"extraJa":null,"extraEn":null},
{"from":"US","to":"KY","atM":2000000,"lat":21.24548,"lon":-81.00048,"kind":"sea","ja":"カリブ海","en":"Caribbean Sea","nearKm":null,"sourceId":1159115379,"nearJa":null,"nearEn":null,"nearRef":null,"extraJa":null,"extraEn":null},
{"from":"KY","to":"SB","atM":250000,"lat":19.27501,"lon":-83.74929,"kind":"sea","ja":"カリブ海","en":"Caribbean Sea","nearKm":null,"sourceId":1159115379,"nearJa":null,"nearEn":null,"nearRef":null,"extraJa":null,"extraEn":null},
{"from":"KY","to":"SB","atM":500000,"lat":19.23228,"lon":-86.13038,"kind":"sea","ja":"カリブ海","en":"Caribbean Sea","nearKm":null,"sourceId":1159115379,"nearJa":null,"nearEn":null,"nearRef":null,"extraJa":null,"extraEn":null},
{"from":"KY","to":"SB","atM":1000000,"lat":19.05471,"lon":-90.88665,"kind":"city","ja":"チャンポトン","en":"Champotón","nearKm":37,"sourceId":1159138495,"nearJa":"チャンポトン","nearEn":"Champotón","nearRef":1159138495,"extraJa":null,"extraEn":null},
{"from":"KY","to":"SB","atM":1500000,"lat":18.75568,"lon":-95.62928,"kind":"sea","ja":"カンペチェ湾","en":"Bay of Campeche","nearKm":47,"sourceId":1159116059,"nearJa":"Santiago Tuxtla","nearEn":"Santiago Tuxtla","nearRef":1159138603,"extraJa":null,"extraEn":null},
{"from":"KY","to":"SB","atM":2000000,"lat":18.33766,"lon":-100.35182,"kind":"city","ja":"シウダー・アルタミラノ","en":"Ciudad Altamirano","nearKm":32,"sourceId":1159138563,"nearJa":"シウダー・アルタミラノ","nearEn":"Ciudad Altamirano","nearRef":1159138563,"extraJa":null,"extraEn":null},
{"from":"KY","to":"SB","atM":2500000,"lat":17.80405,"lon":-105.04846,"kind":"sea","ja":"北太平洋","en":"North Pacific Ocean","nearKm":null,"sourceId":1159115079,"nearJa":null,"nearEn":null,"nearRef":null,"extraJa":null,"extraEn":null},
{"from":"KY","to":"SB","atM":3000000,"lat":17.15914,"lon":-109.71422,"kind":"sea","ja":"北太平洋","en":"North Pacific Ocean","nearKm":null,"sourceId":1159115079,"nearJa":null,"nearEn":null,"nearRef":null,"extraJa":null,"extraEn":null},
{"from":"KY","to":"SB","atM":3500000,"lat":16.40795,"lon":-114.34504,"kind":"sea","ja":"北太平洋","en":"North Pacific Ocean","nearKm":null,"sourceId":1159115079,"nearJa":null,"nearEn":null,"nearRef":null,"extraJa":null,"extraEn":null},
{"from":"KY","to":"SB","atM":4000000,"lat":15.5562,"lon":-118.93791,"kind":"sea","ja":"北太平洋","en":"North Pacific Ocean","nearKm":null,"sourceId":1159115079,"nearJa":null,"nearEn":null,"nearRef":null,"extraJa":null,"extraEn":null},
{"from":"KY","to":"SB","atM":4500000,"lat":14.61018,"lon":-123.49087,"kind":"sea","ja":"北太平洋","en":"North Pacific Ocean","nearKm":null,"sourceId":1159115079,"nearJa":null,"nearEn":null,"nearRef":null,"extraJa":null,"extraEn":null},
{"from":"KY","to":"SB","atM":5000000,"lat":13.57668,"lon":-128.00305,"kind":"sea","ja":"北太平洋","en":"North Pacific Ocean","nearKm":null,"sourceId":1159115079,"nearJa":null,"nearEn":null,"nearRef":null,"extraJa":null,"extraEn":null},
{"from":"KY","to":"SB","atM":5500000,"lat":12.46284,"lon":-132.47461,"kind":"sea","ja":"北太平洋","en":"North Pacific Ocean","nearKm":null,"sourceId":1159115079,"nearJa":null,"nearEn":null,"nearRef":null,"extraJa":null,"extraEn":null},
{"from":"KY","to":"SB","atM":6000000,"lat":11.27615,"lon":-136.9067,"kind":"sea","ja":"北太平洋","en":"North Pacific Ocean","nearKm":null,"sourceId":1159115079,"nearJa":null,"nearEn":null,"nearRef":null,"extraJa":null,"extraEn":null},
{"from":"KY","to":"SB","atM":6500000,"lat":10.02429,"lon":-141.30137,"kind":"sea","ja":"北太平洋","en":"North Pacific Ocean","nearKm":null,"sourceId":1159115079,"nearJa":null,"nearEn":null,"nearRef":null,"extraJa":null,"extraEn":null},
{"from":"KY","to":"SB","atM":7000000,"lat":8.71513,"lon":-145.66148,"kind":"sea","ja":"北太平洋","en":"North Pacific Ocean","nearKm":null,"sourceId":1159115079,"nearJa":null,"nearEn":null,"nearRef":null,"extraJa":null,"extraEn":null},
{"from":"KY","to":"SB","atM":7500000,"lat":7.35665,"lon":-149.99061,"kind":"sea","ja":"北太平洋","en":"North Pacific Ocean","nearKm":null,"sourceId":1159115079,"nearJa":null,"nearEn":null,"nearRef":null,"extraJa":null,"extraEn":null},
{"from":"KY","to":"SB","atM":8000000,"lat":5.95691,"lon":-154.29293,"kind":"sea","ja":"北太平洋","en":"North Pacific Ocean","nearKm":null,"sourceId":1159115079,"nearJa":null,"nearEn":null,"nearRef":null,"extraJa":null,"extraEn":null},
{"from":"KY","to":"SB","atM":8500000,"lat":4.52401,"lon":-158.57314,"kind":"sea","ja":"北太平洋","en":"North Pacific Ocean","nearKm":null,"sourceId":1159115079,"nearJa":null,"nearEn":null,"nearRef":null,"extraJa":null,"extraEn":null},
{"from":"KY","to":"SB","atM":9000000,"lat":3.06607,"lon":-162.8363,"kind":"sea","ja":"北太平洋","en":"North Pacific Ocean","nearKm":null,"sourceId":1159115079,"nearJa":null,"nearEn":null,"nearRef":null,"extraJa":null,"extraEn":null},
{"from":"KY","to":"SB","atM":9500000,"lat":1.59125,"lon":-167.0878,"kind":"sea","ja":"北太平洋","en":"North Pacific Ocean","nearKm":null,"sourceId":1159115079,"nearJa":null,"nearEn":null,"nearRef":null,"extraJa":null,"extraEn":null},
{"from":"KY","to":"SB","atM":10000000,"lat":0.10769,"lon":-171.33321,"kind":"sea","ja":"北太平洋","en":"North Pacific Ocean","nearKm":null,"sourceId":1159115099,"nearJa":null,"nearEn":null,"nearRef":null,"extraJa":"赤道付近","extraEn":"Near the equator"},
{"from":"KY","to":"SB","atM":10500000,"lat":-1.37647,"lon":-175.5782,"kind":"sea","ja":"南太平洋","en":"South Pacific Ocean","nearKm":null,"sourceId":1159115099,"nearJa":null,"nearEn":null,"nearRef":null,"extraJa":null,"extraEn":null},
{"from":"KY","to":"SB","atM":11000000,"lat":-2.85306,"lon":-179.82847,"kind":"sea","ja":"南太平洋","en":"South Pacific Ocean","nearKm":null,"sourceId":1159115099,"nearJa":null,"nearEn":null,"nearRef":null,"extraJa":"経度180°付近","extraEn":"Near the 180° meridian"},
{"from":"KY","to":"SB","atM":11500000,"lat":-4.31395,"lon":175.9104,"kind":"sea","ja":"南太平洋","en":"South Pacific Ocean","nearKm":null,"sourceId":1159115099,"nearJa":null,"nearEn":null,"nearRef":null,"extraJa":null,"extraEn":null},
{"from":"KY","to":"SB","atM":12000000,"lat":-5.75099,"lon":171.63299,"kind":"sea","ja":"南太平洋","en":"South Pacific Ocean","nearKm":null,"sourceId":1159115099,"nearJa":null,"nearEn":null,"nearRef":null,"extraJa":null,"extraEn":null},
{"from":"KY","to":"SB","atM":12500000,"lat":-7.15604,"lon":167.33417,"kind":"sea","ja":"南太平洋","en":"South Pacific Ocean","nearKm":null,"sourceId":1159115099,"nearJa":null,"nearEn":null,"nearRef":null,"extraJa":null,"extraEn":null},
{"from":"KY","to":"SB","atM":13000000,"lat":-8.52101,"lon":163.00921,"kind":"sea","ja":"南太平洋","en":"South Pacific Ocean","nearKm":null,"sourceId":1159115099,"nearJa":null,"nearEn":null,"nearRef":null,"extraJa":null,"extraEn":null},
{"from":"SB","to":"JP","atM":250000,"lat":-7.35922,"lon":159.12597,"kind":"sea","ja":"南太平洋","en":"South Pacific Ocean","nearKm":null,"sourceId":1159115099,"nearJa":null,"nearEn":null,"nearRef":null,"extraJa":null,"extraEn":null},
{"from":"SB","to":"JP","atM":500000,"lat":-5.27126,"lon":158.28698,"kind":"sea","ja":"南太平洋","en":"South Pacific Ocean","nearKm":null,"sourceId":1159115099,"nearJa":null,"nearEn":null,"nearRef":null,"extraJa":null,"extraEn":null},
{"from":"SB","to":"JP","atM":1000000,"lat":-1.09245,"lon":156.62363,"kind":"sea","ja":"南太平洋","en":"South Pacific Ocean","nearKm":null,"sourceId":1159115099,"nearJa":null,"nearEn":null,"nearRef":null,"extraJa":null,"extraEn":null},
{"from":"SB","to":"JP","atM":1500000,"lat":3.08729,"lon":154.9649,"kind":"sea","ja":"北太平洋","en":"North Pacific Ocean","nearKm":null,"sourceId":1159115079,"nearJa":null,"nearEn":null,"nearRef":null,"extraJa":null,"extraEn":null},
{"from":"SB","to":"JP","atM":2000000,"lat":7.26442,"lon":153.29305,"kind":"sea","ja":"北太平洋","en":"North Pacific Ocean","nearKm":null,"sourceId":1159115079,"nearJa":null,"nearEn":null,"nearRef":null,"extraJa":null,"extraEn":null},
{"from":"SB","to":"JP","atM":2500000,"lat":11.43531,"lon":151.58981,"kind":"sea","ja":"北太平洋","en":"North Pacific Ocean","nearKm":null,"sourceId":1159115079,"nearJa":null,"nearEn":null,"nearRef":null,"extraJa":null,"extraEn":null},
{"from":"SB","to":"JP","atM":3000000,"lat":15.59608,"lon":149.83564,"kind":"sea","ja":"北太平洋","en":"North Pacific Ocean","nearKm":null,"sourceId":1159115079,"nearJa":null,"nearEn":null,"nearRef":null,"extraJa":null,"extraEn":null},
{"from":"SB","to":"JP","atM":3500000,"lat":19.74236,"lon":148.0089,"kind":"sea","ja":"北太平洋","en":"North Pacific Ocean","nearKm":null,"sourceId":1159115079,"nearJa":null,"nearEn":null,"nearRef":null,"extraJa":null,"extraEn":null},
{"from":"SB","to":"JP","atM":4000000,"lat":23.86914,"lon":146.08481,"kind":"sea","ja":"北太平洋","en":"North Pacific Ocean","nearKm":null,"sourceId":1159115079,"nearJa":null,"nearEn":null,"nearRef":null,"extraJa":null,"extraEn":null},
{"from":"SB","to":"JP","atM":4500000,"lat":27.97044,"lon":144.03425,"kind":"sea","ja":"北太平洋","en":"North Pacific Ocean","nearKm":null,"sourceId":1159115079,"nearJa":null,"nearEn":null,"nearRef":null,"extraJa":null,"extraEn":null},
{"from":"SB","to":"JP","atM":5000000,"lat":32.03894,"lon":141.82206,"kind":"sea","ja":"北太平洋","en":"North Pacific Ocean","nearKm":null,"sourceId":1159115079,"nearJa":null,"nearEn":null,"nearRef":null,"extraJa":null,"extraEn":null}
].map(Object.freeze));

export function geographyProgress(p){
 if(p.done)return {done:true,checkpoints:[],next:null,last:null,remaining:0,destination:null};
 const origin=p.stops[p.reached],destination=p.stops[p.reached+1];
 const checkpoints=GEO_CHECKPOINTS.filter(c=>c.from===origin.p.code&&c.to===destination.p.code)
  .map(c=>({...c,threshold:origin.threshold+c.atM,reached:c.atM<=p.legMetres}));
 const last=checkpoints.filter(c=>c.reached).at(-1)??null;
 const next=checkpoints.find(c=>!c.reached)??null;
 return {done:false,checkpoints,last,next,remaining:next?next.atM-p.legMetres:p.remaining,destination};
}
