import { Injectable } from '@angular/core';
import { Router } from '@angular/router';
import { ToastrService } from 'ngx-toastr';

@Injectable({
    providedIn: 'root'
})
export class SharedService {
    isSidebarOpen = true;
    isSidebarSlim = false;

    siteConfig: any;
    userData: any;

    get currency(): string {
        return this.siteConfig?.currency || '£';
    }

    deviceWidth: number;
    deviceHeight: number;

    currentTheme: 'light' | 'dark' = 'light';

    constructor(
        private router: Router,
        private toastr: ToastrService
    ) {
        if (localStorage.getItem('admin_data')) {
            this.userData = JSON.parse(atob(localStorage.getItem('admin_data')!));
        }
    }

    logout() {
        localStorage.removeItem('admin_data');
        localStorage.clear();
        this.router.navigate(['/']);
    }

    showAlert(type: number, title: string, message?: string) {
        const opts = { enableHtml: true, progressBar: true, positionClass: 'toast-top-right' as const };
        if (type === 1) this.toastr.success(title, message || '', opts);
        else if (type === 2) this.toastr.warning(title, message || '', opts);
        else if (type === 3) this.toastr.error(title, message || '', opts);
        else if (type === 4) this.toastr.info(title, message || '', opts);
    }

    openURL(url: string) {
        window.open(url, '_blank');
    }
}
