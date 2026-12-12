import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { urlConstant } from '../constant/urlConst';

interface HomeBanner {
    type: string;
    url: string;
    forMobile: boolean | number;
}

@Injectable({
    providedIn: 'root'
})
export class HomeBannerService {
    constructor(private http: HttpClient) { }

    getActiveBanners() {
        return this.http.get<{ data: HomeBanner[] }>(urlConstant.HomeBannerAPI.getActiveBanners);
    }
}
