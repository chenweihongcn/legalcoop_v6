package com.legalcoop.persistence.config;

import com.baomidou.mybatisplus.autoconfigure.ConfigurationCustomizer;
import com.legalcoop.persistence.interceptor.TenantRlsInterceptor;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
public class MyBatisConfig {

    @Bean
    public ConfigurationCustomizer mybatisConfigurationCustomizer() {
        return configuration -> configuration.addInterceptor(new TenantRlsInterceptor());
    }
}
