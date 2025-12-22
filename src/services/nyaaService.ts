import nyaa from 'nyaa-si'

export class NyaaService {
    private _nyaaClient: nyaa;

    constructor() {
        this._nyaaClient = new nyaa({
            baseUrl: "https://nyaa.si",
            mode: "html"
        })
    }
}