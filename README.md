# 지진의 왕

중학교 과학 수업을 위해 만든 세계 지진·판 경계 탐구 정적 웹앱입니다.  
별도의 서버, 데이터베이스, 로그인, API 키 없이 브라우저에서 직접 USGS 공개 자료를 불러와 세계 지도 위에 시각화합니다.

## 앱 목적

- 최근 24시간·7일·30일 동안 발생한 규모 2.5 이상의 지진 분포를 세계 지도에서 탐색합니다.
- 지진의 **규모**(원의 반지름)와 **발생 깊이**(원의 색과 구간 텍스트)를 비교합니다.
- **판 경계 레이어**(수렴·발산·보존·기타·미분류 경계)를 켜고 끄며 지진 발생 위치와 판 경계의 관계를 탐구합니다.
- **수업에서 탐구하기** 활동(관찰 → 예상 → 비교 → 설명)을 통해 학생용 질문과 교사용 해설을 활용할 수 있습니다.

## 데이터 출처

- **지진 데이터**: [USGS Earthquake Hazards Program](https://earthquake.usgs.gov/earthquakes/feed/) 공개 GeoJSON 피드 (`2.5_day.geojson`, `2.5_week.geojson`, `2.5_month.geojson`)
- **판 경계 데이터**: [USGS Tectonic Plate Boundaries](https://earthquake.usgs.gov/arcgis/rest/services/eq/map_plateboundaries/MapServer) 공개 ArcGIS REST GeoJSON 서비스 (원자료: Peter Bird, 2003)
- **배경 지도**: [OpenStreetMap](https://www.openstreetmap.org/copyright) (`© OpenStreetMap contributors`)

## 실행 및 빌드 명령

```bash
# 의존성 설치
npm install

# 개발 서버 실행
npm run dev

# TypeScript 타입 검사
npm run lint

# 정적 배포용 빌드 (dist/ 생성)
npm run build
```

## Netlify 배포 설정

저장소 루트의 `netlify.toml`에 다음과 같이 설정되어 있습니다.

```toml
[build]
  command = "npm run build"
  publish = "dist"
```

- 별도의 환경 변수(`.env`)나 API 키 설정이 필요하지 않습니다.
- 단일 화면 정적 웹앱으로 동작하므로 별도의 서버 함수나 라우팅 리다이렉트 설정이 필요하지 않습니다.

## 자료의 한계

- 이 앱은 선택한 기간(최근 24시간·7일·30일)과 규모 2.5 이상 조건에 해당하는 공개 자료만 보여 주며, 전 세계의 모든 지진을 빠짐없이 표시하지 않습니다.
- 지도에 표시되는 원의 크기는 시각적 비교를 위한 것이며 실제 방출 에너지 비율이나 피해 반경을 뜻하지 않습니다.
- 규모는 지진의 크기를 나타내는 값이고, 진도는 장소에 따라 달라지는 흔들림의 정도입니다.
- 판 경계는 참고 모델입니다. 지진은 판 내부에서도 발생할 수 있으며, 이 지도는 지역별 안전도를 판정하거나 미래의 지진을 예측하지 않습니다.
