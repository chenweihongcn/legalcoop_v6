package com.legalcoop.tenant.config;

import com.legalcoop.common.exception.ResourceNotFoundException;
import com.legalcoop.common.tenant.TenantContextHolder;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.servlet.HandlerInterceptor;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

/**
 * Java tenant case APIs are retained in source only for controlled legacy fallback.
 * Keep them disabled by default so an accidental proxy/process switch cannot re-expose
 * the older case visibility semantics that diverge from the Node mainline.
 */
@Configuration
public class CaseApiExposureConfig implements WebMvcConfigurer {

    private static final Logger log = LoggerFactory.getLogger(CaseApiExposureConfig.class);

    private final boolean casesEndpointsEnabled;

    public CaseApiExposureConfig(
        @Value("${legalcoop.tenant-api.cases-endpoints-enabled:false}") boolean casesEndpointsEnabled
    ) {
        this.casesEndpointsEnabled = casesEndpointsEnabled;
    }

    @Override
    public void addInterceptors(InterceptorRegistry registry) {
        registry.addInterceptor(new HandlerInterceptor() {
            @Override
            public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler) {
                if (casesEndpointsEnabled) {
                    return true;
                }

                log.warn(
                    "Blocked disabled Java case API: method={} path={} tenant={} user={}",
                    request.getMethod(),
                    request.getRequestURI(),
                    TenantContextHolder.getTenantId(),
                    TenantContextHolder.getUserId()
                );
                throw new ResourceNotFoundException(
                    "Java tenant case APIs are disabled; use the Node mainline or explicitly enable legalcoop.tenant-api.cases-endpoints-enabled=true"
                );
            }
        }).addPathPatterns("/api/tenant/cases", "/api/tenant/cases/**");
    }
}