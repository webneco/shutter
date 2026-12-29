# What the 3D shop is made of

| Files | Where they come from |
| --- | --- |
| `aunty.glb`, `skin*`, `hair*`, `sari*`, `eye` | The customer, modelled and painted for Shutter. Her body starts from the [MakeHuman](https://static.makehumancommunity.org) base mesh, which is CC0. She is nobody real |
| `street`, `soft` | The street across the road, a picture generated with Gemini for Shutter. `soft` is the same picture out of focus |
| `frame`, `counter`, `inside`, `awning`, `roller`, `auto`, `env` | Modelled for Shutter and rendered in Blender |
| `clothes/`, `jewellery/`, `sweets/`, `phones/`, `tea/`, `bags/` | The same four pictures of the shop with other goods, paint and awning. Every item in them, from the kettle to the anklets, is modelled for Shutter and rendered in Blender. No brand is shown |

The model is packed with meshopt and the pictures are WebP. The general store and the customer are about 2.2 MB, loaded after the page is ready to use. Another shop adds 200 to 290 KB, and only the one in use is loaded.
