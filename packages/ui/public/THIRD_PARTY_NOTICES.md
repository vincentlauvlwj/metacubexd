# Overview third-party notices

## zashboard

The globe renderer, connection routes, GeoIP worker, IndexedDB storage, MMDB reader,
globe interface, connection topology Sankey diagram, and current IP card are adapted from [Zephyruso/zashboard](https://github.com/Zephyruso/zashboard/tree/a35833eec890c2aaa2bfe5f8797892a6998b4c78).

Copyright 2024 Zephyruso

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the “Software”), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED “AS IS”, WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

## Earth and stars textures

Solar System Scope created the Earth day, night, bump, roughness, cloud and star
textures. zashboard resized the Earth textures, combined their surface channels,
and encoded them as `earth-day.webp`, `earth-night.webp` and `earth-surface.webp`.
`background.jpg` preserves the original 2K stars image.
[Solar System Scope textures](https://www.solarsystemscope.com/textures/) ·
[2K stars image](https://www.solarsystemscope.com/textures/download/2k_stars.jpg) ·
[Creative Commons Attribution 4.0 International](https://creativecommons.org/licenses/by/4.0/)

## DB-IP City Lite

IP geolocation data provided by [DB-IP.com](https://db-ip.com/db/lite.php).
When the user enables local lookup, the dashboard can download and store DB-IP
City Lite in the browser. [dbip-city-lite distribution](https://www.npmjs.com/package/dbip-city-lite) ·
[Creative Commons Attribution 4.0 International](https://creativecommons.org/licenses/by/4.0/)

## Three.js

The renderer uses Three.js. The Earth's node material is adapted from the
[Three.js WebGPU TSL Earth example](https://threejs.org/examples/webgpu_tsl_earth.html).

The MIT License

Copyright © 2010-2026 three.js authors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.

## ipaddr.js

The local MMDB reader uses [ipaddr.js](https://github.com/whitequark/ipaddr.js) to parse IP addresses.

Copyright (C) 2011-2017 whitequark <whitequark@whitequark.org>

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.

## Apache ECharts

The connection topology chart uses Apache ECharts and ZRender. Their copyright notices and license terms are included in [ECharts licenses](./echarts-licenses.txt).
